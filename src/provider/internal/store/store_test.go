package store

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

// sample 模拟 plants.json：字段以原文为准，这里只用最小事实。
const sample = `[
  {
    "id": "plant-ningbo",
    "name": "宁波精工制造厂",
    "city": "宁波",
    "products": ["精密齿轮", "液压阀"],
    "capacity": "月产 3 万件",
    "contact": "0574-0000000"
  },
  {
    "id": "plant-chuzhou",
    "name": "滁州装配厂",
    "city": "滁州",
    "products": ["家电外壳"],
    "notes": "只接批量订单"
  }
]`

func TestLoadFromFile(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "plants.json")
	if err := os.WriteFile(path, []byte(sample), 0o644); err != nil {
		t.Fatalf("write fixture: %v", err)
	}

	cat, err := New(path)
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	if got, want := cat.Len(), 2; got != want {
		t.Fatalf("Len = %d, want %d", got, want)
	}
	if got := len(cat.List()); got != 2 {
		t.Fatalf("List has %d plants, want 2", got)
	}
}

func TestLoadKeepsFieldNamesAndValues(t *testing.T) {
	cat, err := Load([]byte(sample), "inline")
	if err != nil {
		t.Fatalf("Load: %v", err)
	}

	p, ok := cat.Get("plant-ningbo")
	if !ok {
		t.Fatal("plant-ningbo not found")
	}
	if p.ID != "plant-ningbo" {
		t.Fatalf("ID = %q", p.ID)
	}

	// 原文照发：字段名不改，缺失字段不凭空补出。
	raw, err := json.Marshal(p)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if m["name"] != "宁波精工制造厂" || m["city"] != "宁波" || m["capacity"] != "月产 3 万件" {
		t.Fatalf("unexpected fields: %v", m)
	}
	if _, exists := m["notes"]; exists {
		t.Fatalf("omitted field leaked into JSON: %s", raw)
	}
	prods, ok := m["products"].([]any)
	if !ok || len(prods) != 2 || prods[0] != "精密齿轮" {
		t.Fatalf("products = %v", m["products"])
	}
}

func TestGetMissing(t *testing.T) {
	cat, err := Load([]byte(sample), "inline")
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if p, ok := cat.Get("no-such-plant"); ok || p.ID != "" {
		t.Fatalf("Get on unknown id = %+v, %v; want zero value, false", p, ok)
	}
}

func TestListReturnsCopy(t *testing.T) {
	cat, err := Load([]byte(sample), "inline")
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	list := cat.List()
	list[0].ID = "改了"
	if again, _ := cat.Get("plant-ningbo"); again.ID != "plant-ningbo" {
		t.Fatalf("Catalog state mutated through List(): %q", again.ID)
	}
}

func TestLoadRejectsBadInput(t *testing.T) {
	cases := map[string]string{
		"broken json":   `[{"id":`,
		"not an array":  `{"id":"a"}`,
		"missing id":    `[{"name":"无 id"}]`,
		"duplicate id":  `[{"id":"a","name":"A"},{"id":"a","name":"B"}]`,
		"not an object": `[123]`,
	}
	for name, raw := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := Load([]byte(raw), "inline"); err == nil {
				t.Fatalf("Load(%s) should fail", name)
			}
		})
	}
}

func TestNewMissingFile(t *testing.T) {
	if _, err := New(filepath.Join(t.TempDir(), "nope.json")); err == nil {
		t.Fatal("New on missing file should fail")
	}
}
