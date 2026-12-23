package order

import (
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"
)

// fixedClock 让 CreatedAt 可预期。
func fixedClock(t time.Time) func() time.Time {
	return func() time.Time { return t }
}

func at(day, hour, minute int) time.Time {
	return time.Date(2026, 12, day, hour, minute, 0, 0, time.Local)
}

func TestCreateAssignsIDAndCreatedAt(t *testing.T) {
	b := NewBook()
	b.now = fixedClock(at(22, 18, 30))

	o, err := b.Create("plant-ningbo", []Item{{Product: "精密齿轮", Qty: 2, UnitPrice: 12}}, "2026-12-31")
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if o.ID != "ord-1" {
		t.Fatalf("first id = %q, want ord-1", o.ID)
	}
	if o.PlantID != "plant-ningbo" || o.DueDate != "2026-12-31" {
		t.Fatalf("fields not carried: %+v", o)
	}
	if !o.CreatedAt.Equal(at(22, 18, 30)) {
		t.Fatalf("createdAt = %v", o.CreatedAt)
	}

	o2, err := b.Create("plant-chuzhou", []Item{{Product: "家电外壳", Qty: 1, UnitPrice: 18}}, "")
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if o2.ID != "ord-2" {
		t.Fatalf("second id = %q, want ord-2", o2.ID)
	}
}

func TestCreateValidates(t *testing.T) {
	b := NewBook()
	cases := []struct {
		name    string
		plantID string
		items   []Item
		want    error
	}{
		{"no plant", "", []Item{{Product: "齿轮", Qty: 1, UnitPrice: 1}}, ErrPlantRequired},
		{"no items", "p", nil, ErrItemsRequired},
		{"empty items", "p", []Item{}, ErrItemsRequired},
		{"no product", "p", []Item{{Product: "", Qty: 1, UnitPrice: 1}}, ErrInvalidItem},
		{"zero qty", "p", []Item{{Product: "齿轮", Qty: 0, UnitPrice: 1}}, ErrInvalidItem},
		{"negative qty", "p", []Item{{Product: "齿轮", Qty: -2, UnitPrice: 1}}, ErrInvalidItem},
		{"negative price", "p", []Item{{Product: "齿轮", Qty: 1, UnitPrice: -1}}, ErrInvalidItem},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if _, err := b.Create(c.plantID, c.items, ""); !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
		})
	}
	if got := len(b.List("")); got != 0 {
		t.Fatalf("rejected creates should not be stored, got %d orders", got)
	}
}

func TestCreateCopiesItems(t *testing.T) {
	b := NewBook()
	items := []Item{{Product: "齿轮", Qty: 1, UnitPrice: 10}}
	o, err := b.Create("p", items, "")
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	items[0].Qty = 99
	if o.Items[0].Qty != 1 {
		t.Fatalf("stored order shares caller slice: qty = %d", o.Items[0].Qty)
	}
	stored := b.List("p")
	stored[0].Items[0].Product = "改了"
	if again := b.List("p"); again[0].Items[0].Product != "齿轮" {
		t.Fatalf("stored order mutated through List(): %q", again[0].Items[0].Product)
	}
}

func TestListFiltersByPlant(t *testing.T) {
	b := NewBook()
	mustCreate(t, b, "plant-ningbo", Item{Product: "齿轮", Qty: 1, UnitPrice: 12})
	mustCreate(t, b, "plant-chuzhou", Item{Product: "外壳", Qty: 1, UnitPrice: 18})
	mustCreate(t, b, "plant-ningbo", Item{Product: "液压阀", Qty: 1, UnitPrice: 22})

	if got := len(b.List("")); got != 3 {
		t.Fatalf("all orders = %d, want 3", got)
	}
	nb := b.List("plant-ningbo")
	if len(nb) != 2 {
		t.Fatalf("ningbo orders = %d, want 2", len(nb))
	}
	if nb[0].ID >= nb[1].ID {
		t.Fatalf("orders should be in creation order: %s then %s", nb[0].ID, nb[1].ID)
	}
	if got := len(b.List("no-such-plant")); got != 0 {
		t.Fatalf("unknown plant orders = %d, want 0", got)
	}
	if got := b.List("no-such-plant"); got == nil {
		t.Fatal("List must return an empty slice, not nil (JSON would be null)")
	}
}

func TestSummaryEmpty(t *testing.T) {
	b := NewBook()
	s := b.Summary("plant-ningbo")
	if s.PlantID != "plant-ningbo" || s.Count != 0 || s.TopProduct != "" || s.BusiestDay != "" {
		t.Fatalf("empty summary = %+v", s)
	}
}

func TestSummaryCountTopProductBusiestDay(t *testing.T) {
	b := NewBook()
	b.now = fixedClock(at(22, 10, 5))
	mustCreate(t, b, "plant-ningbo",
		Item{Product: "齿轮", Qty: 2, UnitPrice: 12},
		Item{Product: "液压阀", Qty: 1, UnitPrice: 25},
	)
	b.now = fixedClock(at(22, 10, 40))
	mustCreate(t, b, "plant-ningbo", Item{Product: "齿轮", Qty: 1, UnitPrice: 12})
	// 另一家厂的订单不该进这家厂的聚合。
	b.now = fixedClock(at(23, 19, 10))
	mustCreate(t, b, "plant-chuzhou", Item{Product: "外壳", Qty: 9, UnitPrice: 18})
	b.now = fixedClock(at(24, 19, 20))
	mustCreate(t, b, "plant-ningbo", Item{Product: "液压阀", Qty: 1, UnitPrice: 25})

	s := b.Summary("plant-ningbo")
	if s.Count != 5 { // 2+1+1+1
		t.Fatalf("count = %d, want 5", s.Count)
	}
	if s.TopProduct != "齿轮" { // 3 件 vs 液压阀 2 件
		t.Fatalf("topProduct = %q, want 齿轮", s.TopProduct)
	}
	if s.BusiestDay != "2026-12-22" { // 22 号两单，24 号一单
		t.Fatalf("busiestDay = %q, want 2026-12-22", s.BusiestDay)
	}
}

func TestSummaryTopProductTieBreaksByName(t *testing.T) {
	b := NewBook()
	mustCreate(t, b, "p", Item{Product: "Bread", Qty: 2, UnitPrice: 1})
	mustCreate(t, b, "p", Item{Product: "Apple", Qty: 2, UnitPrice: 1})
	if got := b.Summary("p").TopProduct; got != "Apple" {
		t.Fatalf("tie should pick the smaller name, got %q", got)
	}
}

func TestSummaryBusiestDayTieBreaksByEarlyDay(t *testing.T) {
	b := NewBook()
	b.now = fixedClock(at(25, 9, 0))
	mustCreate(t, b, "p", Item{Product: "齿轮", Qty: 1, UnitPrice: 1})
	b.now = fixedClock(at(20, 9, 0))
	mustCreate(t, b, "p", Item{Product: "齿轮", Qty: 1, UnitPrice: 1})
	if got := b.Summary("p").BusiestDay; got != "2026-12-20" {
		t.Fatalf("tie should pick the early day, got %q", got)
	}
}

func TestSummaryUsesLocalDay(t *testing.T) {
	// 用非 UTC 时区构造时刻，确认聚合按该时区的日期，而不是 UTC 日期。
	loc := time.FixedZone("UTC+8", 8*3600)
	b := NewBook()
	b.now = fixedClock(time.Date(2026, 12, 22, 1, 0, 0, 0, loc))
	mustCreate(t, b, "p", Item{Product: "齿轮", Qty: 1, UnitPrice: 1})
	if got := b.Summary("p").BusiestDay; got != "2026-12-22" {
		t.Fatalf("busiestDay = %q, want 2026-12-22", got)
	}
}

func TestConcurrentCreates(t *testing.T) {
	b := NewBook()
	const workers, each = 8, 25

	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := 0; i < each; i++ {
				if _, err := b.Create("p", []Item{{Product: "齿轮", Qty: 1, UnitPrice: 12}}, ""); err != nil {
					t.Errorf("create: %v", err)
					return
				}
			}
		}()
	}
	wg.Wait()

	orders := b.List("p")
	if len(orders) != workers*each {
		t.Fatalf("orders = %d, want %d", len(orders), workers*each)
	}
	ids := map[string]bool{}
	for _, o := range orders {
		if ids[o.ID] {
			t.Fatalf("duplicate order id %q", o.ID)
		}
		ids[o.ID] = true
	}
	if s := b.Summary("p"); s.Count != workers*each {
		t.Fatalf("summary count = %d, want %d", s.Count, workers*each)
	}
}

func TestSummaryPlantIDSeparatesBooks(t *testing.T) {
	b := NewBook()
	mustCreate(t, b, "a", Item{Product: "齿轮", Qty: 3, UnitPrice: 1})
	mustCreate(t, b, "b", Item{Product: "外壳", Qty: 2, UnitPrice: 1})
	sa, sb := b.Summary("a"), b.Summary("b")
	if sa.Count != 3 || sa.TopProduct != "齿轮" {
		t.Fatalf("a = %+v", sa)
	}
	if sb.Count != 2 || sb.TopProduct != "外壳" {
		t.Fatalf("b = %+v", sb)
	}
}

func TestOrderIDsAreSequential(t *testing.T) {
	b := NewBook()
	for i := 1; i <= 3; i++ {
		if got := mustCreate(t, b, "p", Item{Product: "齿轮", Qty: 1, UnitPrice: 1}).ID; got != fmt.Sprintf("ord-%d", i) {
			t.Fatalf("id #%d = %q", i, got)
		}
	}
}

func mustCreate(t *testing.T, b *Book, plantID string, items ...Item) Order {
	t.Helper()
	o, err := b.Create(plantID, items, "")
	if err != nil {
		t.Fatalf("Create(%s): %v", plantID, err)
	}
	return o
}
