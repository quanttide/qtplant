// Package order 是内存订单表：线程安全、进程内有效、重启即清空。
//
// 它只服务于教学与演示：不落盘、不对账、不接支付。真单据以工厂自己的
// 生产系统为准，这里只是「这一批要做什么」的聚合视图。
package order

import (
	"errors"
	"fmt"
	"sort"
	"sync"
	"time"
)

// Item 是订单里的一行：产品名、件数、单价（元）。
type Item struct {
	Product   string  `json:"product"`
	Qty       int     `json:"qty"`
	UnitPrice float64 `json:"unitPrice"`
}

// Order 是一条订单。ID 形如 ord-1，进程内单调递增。
type Order struct {
	ID        string    `json:"id"`
	PlantID   string    `json:"plantId"`
	Items     []Item    `json:"items"`
	DueDate   string    `json:"dueDate,omitempty"`
	CreatedAt time.Time `json:"createdAt"`
}

// Summary 是一家工厂的聚合视图。没有订单时值为空 / 0。
type Summary struct {
	PlantID    string `json:"plantId"`
	Count      int    `json:"count"`
	TopProduct string `json:"topProduct"`
	BusiestDay string `json:"busiestDay"`
}

var (
	// ErrPlantRequired 表示下单缺 plantId。
	ErrPlantRequired = errors.New("plantId required")
	// ErrItemsRequired 表示 items 为空。
	ErrItemsRequired = errors.New("items required")
	// ErrInvalidItem 表示某一行没有产品名、件数不是正数或单价为负。
	ErrInvalidItem = errors.New("each item needs a product, a positive qty and a non-negative unitPrice")
)

// Book 是订单表本体。并发安全：读写都用同一把锁。
type Book struct {
	mu     sync.RWMutex
	seq    int
	orders []Order
	now    func() time.Time // 测试可替换的时钟
}

// NewBook 建一张空订单表。
func NewBook() *Book {
	return &Book{now: time.Now}
}

// Create 追加一条订单并返回它（含生成的 id 与 createdAt）。
// items 会深拷贝入表，调用方之后改自己的切片不影响已存订单。
func (b *Book) Create(plantID string, items []Item, dueDate string) (Order, error) {
	if plantID == "" {
		return Order{}, ErrPlantRequired
	}
	if len(items) == 0 {
		return Order{}, ErrItemsRequired
	}
	copied := make([]Item, len(items))
	for i, it := range items {
		if it.Product == "" || it.Qty <= 0 || it.UnitPrice < 0 {
			return Order{}, ErrInvalidItem
		}
		copied[i] = it
	}

	b.mu.Lock()
	defer b.mu.Unlock()
	b.seq++
	o := Order{
		ID:        fmt.Sprintf("ord-%d", b.seq),
		PlantID:   plantID,
		Items:     copied,
		DueDate:   dueDate,
		CreatedAt: b.now().Local().Truncate(time.Second),
	}
	b.orders = append(b.orders, o)
	return cloneOrder(o), nil
}

// List 返回订单：plantID 为空时给全量，否则只给该工厂。按创建顺序。
func (b *Book) List(plantID string) []Order {
	b.mu.RLock()
	defer b.mu.RUnlock()
	out := make([]Order, 0, len(b.orders))
	for _, o := range b.orders {
		if plantID == "" || o.PlantID == plantID {
			out = append(out, cloneOrder(o))
		}
	}
	return out
}

// Summary 聚合一家工厂：共几件（qty 之和）、产量最多的产品、下单最多的一天
// （YYYY-MM-DD，按本地时区）。并列时取字典序更小的产品与更早的日期，
// 保证同样输入永远同样的输出。
func (b *Book) Summary(plantID string) Summary {
	b.mu.RLock()
	defer b.mu.RUnlock()

	s := Summary{PlantID: plantID}
	totals := map[string]int{}
	dayOrders := map[string]int{}
	for _, o := range b.orders {
		if o.PlantID != plantID {
			continue
		}
		day := o.CreatedAt.In(time.Local).Format("2006-01-02")
		dayOrders[day]++
		for _, it := range o.Items {
			s.Count += it.Qty
			totals[it.Product] += it.Qty
		}
	}

	if len(totals) > 0 {
		products := make([]string, 0, len(totals))
		for p := range totals {
			products = append(products, p)
		}
		sort.Slice(products, func(i, j int) bool {
			if totals[products[i]] != totals[products[j]] {
				return totals[products[i]] > totals[products[j]]
			}
			return products[i] < products[j]
		})
		s.TopProduct = products[0]
	}

	if len(dayOrders) > 0 {
		days := make([]string, 0, len(dayOrders))
		for d := range dayOrders {
			days = append(days, d)
		}
		sort.Slice(days, func(i, j int) bool {
			if dayOrders[days[i]] != dayOrders[days[j]] {
				return dayOrders[days[i]] > dayOrders[days[j]]
			}
			return days[i] < days[j]
		})
		s.BusiestDay = days[0]
	}
	return s
}

func cloneOrder(o Order) Order {
	items := make([]Item, len(o.Items))
	copy(items, o.Items)
	o.Items = items
	return o
}
