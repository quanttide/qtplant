// Package store 把工厂数据文件（src/site/data/plants.json）读进内存，对外只读。
//
// 事实源只有一个：src/site/data/plants.json。本包不做写入、不缓存到磁盘；
// 字段原样下发——不重命名字段、不增减字段，站点那边改什么，接口就透出什么。
// 启动时校验 id：缺失或重复直接报错，不带半份数据上线。
package store

import (
	"encoding/json"
	"fmt"
	"os"
)

// Plant 是一家工厂。字段保持 plants.json 原文不动：Load 时整条保留为 RawMessage，
// 只额外抽出 id 用于查重与按 id 取单条。MarshalJSON 原样吐出原文。
type Plant struct {
	ID  string          `json:"-"`
	raw json.RawMessage // 原文 JSON 对象
}

// MarshalJSON 原样下发 plants.json 里的那条记录。
func (p Plant) MarshalJSON() ([]byte, error) {
	if len(p.raw) == 0 {
		return []byte("null"), nil
	}
	return p.raw, nil
}

// Raw 返回原文 JSON 的副本，便于测试与调用方查看未类型化的字段。
func (p Plant) Raw() json.RawMessage {
	out := make([]byte, len(p.raw))
	copy(out, p.raw)
	return out
}

// Catalog 是工厂只读集合：启动时一次读入，之后不再回读文件。
type Catalog struct {
	plants []Plant
	index  map[string]int
}

// New 读取一份工厂数据文件。文件缺失、JSON 非法、id 缺失或重复都返回错误，
// 让服务在启动时就失败，而不是带着半份数据上线。
func New(path string) (*Catalog, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read plants file: %w", err)
	}
	return Load(raw, path)
}

// Load 从内存里的 JSON 字节建目录，便于测试与内嵌数据。
func Load(raw []byte, source string) (*Catalog, error) {
	var entries []json.RawMessage
	if err := json.Unmarshal(raw, &entries); err != nil {
		return nil, fmt.Errorf("parse plants file %s: %w", source, err)
	}
	plants := make([]Plant, 0, len(entries))
	index := make(map[string]int, len(entries))
	for i, entry := range entries {
		var meta struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(entry, &meta); err != nil {
			return nil, fmt.Errorf("%s: plant #%d is not an object: %w", source, i, err)
		}
		if meta.ID == "" {
			return nil, fmt.Errorf("%s: plant #%d has no id", source, i)
		}
		if _, dup := index[meta.ID]; dup {
			return nil, fmt.Errorf("%s: duplicate plant id %q", source, meta.ID)
		}
		index[meta.ID] = i
		plants = append(plants, Plant{ID: meta.ID, raw: entry})
	}
	return &Catalog{plants: plants, index: index}, nil
}

// List 返回全部工厂。调用方只读，不要改返回的元素。
func (c *Catalog) List() []Plant {
	out := make([]Plant, len(c.plants))
	copy(out, c.plants)
	return out
}

// Len 是工厂条数。
func (c *Catalog) Len() int {
	return len(c.plants)
}

// Get 按 id 取一家工厂，第二个返回值表示是否存在。
func (c *Catalog) Get(id string) (Plant, bool) {
	i, ok := c.index[id]
	if !ok {
		return Plant{}, false
	}
	return c.plants[i], true
}
