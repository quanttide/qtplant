package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/quanttide/qtplant-provider/internal/api"
	"github.com/quanttide/qtplant-provider/internal/order"
	"github.com/quanttide/qtplant-provider/internal/store"
	"github.com/quanttide/qtplant-provider/internal/version"
)

// fixture 是自带的测试用 plants.json：不依赖 site 端进度。
const fixture = `[
  {
    "id": "plant-ningbo",
    "name": "宁波精工制造厂",
    "city": "宁波",
    "products": ["精密齿轮", "液压阀"],
    "capacity": "月产 3 万件"
  },
  {
    "id": "plant-chuzhou",
    "name": "滁州装配厂",
    "city": "滁州",
    "products": ["家电外壳"],
    "notes": "只接批量订单"
  }
]`

// realPlantsPath 指向站点那份真实工厂数据：src/provider/cmd/server → src/site/data。
func realPlantsPath() string {
	return filepath.Join("..", "..", "..", "site", "data", "plants.json")
}

// startProviderWithFile 用给定数据文件起一个进程内服务，返回 base URL 与厂数。
func startProviderWithFile(t *testing.T, path string) (base string, plants int) {
	t.Helper()

	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read %s: %v", path, err)
	}
	var filePlants []json.RawMessage
	if err := json.Unmarshal(raw, &filePlants); err != nil {
		t.Fatalf("parse %s: %v", path, err)
	}
	cat, err := store.Load(raw, path)
	if err != nil {
		t.Fatalf("load catalog: %v", err)
	}

	srv := httptest.NewServer(api.New(cat, order.NewBook()).Handler())
	t.Cleanup(srv.Close)
	return srv.URL, len(filePlants)
}

// startProvider 用内置 fixture 写临时文件起服务。
func startProvider(t *testing.T) (base string, plants int) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "plants.json")
	if err := os.WriteFile(path, []byte(fixture), 0o644); err != nil {
		t.Fatalf("write fixture: %v", err)
	}
	return startProviderWithFile(t, path)
}

func get(t *testing.T, url string, out any) int {
	t.Helper()
	resp, err := http.Get(url)
	if err != nil {
		t.Fatalf("GET %s: %v", url, err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if out != nil {
		if err := json.Unmarshal(raw, out); err != nil {
			t.Fatalf("decode %s: %v (%s)", url, err, raw)
		}
	}
	return resp.StatusCode
}

func postJSON(t *testing.T, url string, body any, out any) int {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatalf("marshal body: %v", err)
	}
	resp, err := http.Post(url, "application/json", bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("POST %s: %v", url, err)
	}
	defer resp.Body.Close()
	respRaw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if out != nil {
		if err := json.Unmarshal(respRaw, out); err != nil {
			t.Fatalf("decode %s: %v (%s)", url, err, respRaw)
		}
	}
	return resp.StatusCode
}

func TestEndToEnd(t *testing.T) {
	base, fileCount := startProvider(t)
	if fileCount == 0 {
		t.Fatal("fixture is empty; nothing to serve")
	}

	t.Run("healthz", func(t *testing.T) {
		var got struct {
			Status  string `json:"status"`
			Version string `json:"version"`
		}
		if code := get(t, base+"/healthz", &got); code != http.StatusOK {
			t.Fatalf("status = %d", code)
		}
		if got.Status != "ok" || got.Version != version.Version {
			t.Fatalf("healthz = %+v, want ok / %s", got, version.Version)
		}
	})

	t.Run("version", func(t *testing.T) {
		var got struct {
			Version string `json:"version"`
		}
		if code := get(t, base+"/version", &got); code != http.StatusOK {
			t.Fatalf("status = %d", code)
		}
		if got.Version != version.Version {
			t.Fatalf("version = %q, want %q", got.Version, version.Version)
		}
	})

	t.Run("plants count matches file", func(t *testing.T) {
		var got struct {
			Plants []map[string]any `json:"plants"`
		}
		if code := get(t, base+"/plants", &got); code != http.StatusOK {
			t.Fatalf("status = %d", code)
		}
		if len(got.Plants) != fileCount {
			t.Fatalf("/plants returned %d 家, file has %d", len(got.Plants), fileCount)
		}
		// 字段原样下发：原文的 id / name / city 都在，缺失字段不补。
		for _, p := range got.Plants {
			if p["id"] == "" || p["id"] == nil {
				t.Fatalf("plant without id: %v", p)
			}
			if _, ok := p["name"]; !ok {
				t.Fatalf("plant %v has no name field", p["id"])
			}
			if _, ok := p["city"]; !ok {
				t.Fatalf("plant %v has no city field", p["id"])
			}
		}
		// fixture 第一条没有 notes，不应冒出空字段。
		if _, exists := got.Plants[0]["notes"]; exists {
			t.Fatalf("omitted field leaked: %v", got.Plants[0])
		}
	})

	t.Run("order then summary", func(t *testing.T) {
		var created struct {
			Order struct {
				ID        string `json:"id"`
				PlantID   string `json:"plantId"`
				DueDate   string `json:"dueDate"`
				CreatedAt string `json:"createdAt"`
				Items     []struct {
					Product   string  `json:"product"`
					Qty       int     `json:"qty"`
					UnitPrice float64 `json:"unitPrice"`
				} `json:"items"`
			} `json:"order"`
		}
		body := map[string]any{
			"plantId": "plant-ningbo",
			"items": []map[string]any{
				{"product": "精密齿轮", "qty": 2, "unitPrice": 12},
				{"product": "液压阀", "qty": 1, "unitPrice": 25},
			},
			"dueDate": "2026-12-31",
		}
		if code := postJSON(t, base+"/orders", body, &created); code != http.StatusCreated {
			t.Fatalf("status = %d, want 201", code)
		}
		if created.Order.ID != "ord-1" {
			t.Fatalf("order id = %q, want ord-1", created.Order.ID)
		}
		if created.Order.PlantID != "plant-ningbo" || created.Order.DueDate != "2026-12-31" {
			t.Fatalf("order fields not echoed: %+v", created.Order)
		}
		if len(created.Order.Items) != 2 {
			t.Fatalf("items = %d, want 2", len(created.Order.Items))
		}
		createdAt, err := time.Parse(time.RFC3339, created.Order.CreatedAt)
		if err != nil {
			t.Fatalf("createdAt %q is not RFC3339: %v", created.Order.CreatedAt, err)
		}

		var listed struct {
			Orders []struct {
				ID string `json:"id"`
			} `json:"orders"`
		}
		if code := get(t, base+"/orders?plantId=plant-ningbo", &listed); code != http.StatusOK {
			t.Fatalf("status = %d", code)
		}
		if len(listed.Orders) != 1 || listed.Orders[0].ID != "ord-1" {
			t.Fatalf("orders = %+v", listed.Orders)
		}

		var summary struct {
			PlantID    string `json:"plantId"`
			Count      int    `json:"count"`
			TopProduct string `json:"topProduct"`
			BusiestDay string `json:"busiestDay"`
		}
		if code := get(t, base+"/orders/summary?plantId=plant-ningbo", &summary); code != http.StatusOK {
			t.Fatalf("status = %d", code)
		}
		if summary.PlantID != "plant-ningbo" {
			t.Fatalf("summary plantId = %q", summary.PlantID)
		}
		if summary.Count != 3 { // 2 + 1
			t.Fatalf("summary count = %d, want 3", summary.Count)
		}
		if summary.TopProduct != "精密齿轮" {
			t.Fatalf("summary topProduct = %q, want 精密齿轮", summary.TopProduct)
		}
		if want := createdAt.Local().Format("2006-01-02"); summary.BusiestDay != want {
			t.Fatalf("summary busiestDay = %q, want %q", summary.BusiestDay, want)
		}
	})

	t.Run("plant detail and 404", func(t *testing.T) {
		var detail struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		}
		if code := get(t, base+"/plants/plant-ningbo", &detail); code != http.StatusOK {
			t.Fatalf("status = %d", code)
		}
		if detail.ID != "plant-ningbo" || detail.Name != "宁波精工制造厂" {
			t.Fatalf("detail = %+v", detail)
		}

		var apiErr struct {
			Error string `json:"error"`
		}
		if code := get(t, base+"/plants/no-such-plant", &apiErr); code != http.StatusNotFound {
			t.Fatalf("status = %d, want 404", code)
		}
		if apiErr.Error == "" {
			t.Fatal("404 body should carry an error message")
		}
	})

	t.Run("bad order bodies", func(t *testing.T) {
		var apiErr struct {
			Error string `json:"error"`
		}
		code := postJSON(t, base+"/orders", map[string]any{
			"items": []map[string]any{{"product": "精密齿轮", "qty": 1, "unitPrice": 12}},
		}, &apiErr)
		if code != http.StatusBadRequest || apiErr.Error == "" {
			t.Fatalf("missing plantId: status %d err %q", code, apiErr.Error)
		}

		code = postJSON(t, base+"/orders", map[string]any{
			"plantId": "plant-ningbo",
			"items":   []map[string]any{},
		}, &apiErr)
		if code != http.StatusBadRequest || apiErr.Error == "" {
			t.Fatalf("empty items: status %d err %q", code, apiErr.Error)
		}

		code = postJSON(t, base+"/orders/", map[string]string{}, nil)
		if code != http.StatusMethodNotAllowed && code != http.StatusNotFound && code != http.StatusBadRequest {
			t.Fatalf("unexpected status for /orders/ = %d", code)
		}
	})

	t.Run("summary of plant without orders", func(t *testing.T) {
		var summary struct {
			PlantID    string `json:"plantId"`
			Count      int    `json:"count"`
			TopProduct string `json:"topProduct"`
			BusiestDay string `json:"busiestDay"`
		}
		code := get(t, base+"/orders/summary?plantId=no-orders-here", &summary)
		if code != http.StatusOK {
			t.Fatalf("status = %d", code)
		}
		if summary.Count != 0 || summary.TopProduct != "" || summary.BusiestDay != "" {
			t.Fatalf("empty summary = %+v", summary)
		}
	})
}

// TestRealPlantsFile 读站点那份真 plants.json；文件还没建就跳过，不卡住并行开发。
func TestRealPlantsFile(t *testing.T) {
	path := realPlantsPath()
	if _, err := os.Stat(path); err != nil {
		t.Skipf("真实工厂数据尚未就绪：%s", path)
	}

	base, fileCount := startProviderWithFile(t, path)
	if fileCount == 0 {
		t.Skip("真实 plants.json 为空，跳过")
	}

	var got struct {
		Plants []map[string]any `json:"plants"`
	}
	if code := get(t, base+"/plants", &got); code != http.StatusOK {
		t.Fatalf("status = %d", code)
	}
	if len(got.Plants) != fileCount {
		t.Fatalf("/plants returned %d 家, file has %d", len(got.Plants), fileCount)
	}

	// 取第一家真厂下一个单，summary 的件数与头名必须对得上。
	id, _ := got.Plants[0]["id"].(string)
	if id == "" {
		t.Fatalf("first plant has no id: %v", got.Plants[0])
	}
	var created struct {
		Order struct {
			ID string `json:"id"`
		} `json:"order"`
	}
	body := map[string]any{
		"plantId": id,
		"items": []map[string]any{
			{"product": "测试产品", "qty": 4, "unitPrice": 2.5},
		},
		"dueDate": "2026-12-31",
	}
	if code := postJSON(t, base+"/orders", body, &created); code != http.StatusCreated {
		t.Fatalf("status = %d, want 201", code)
	}
	if created.Order.ID != "ord-1" {
		t.Fatalf("order id = %q, want ord-1", created.Order.ID)
	}

	var summary struct {
		PlantID    string `json:"plantId"`
		Count      int    `json:"count"`
		TopProduct string `json:"topProduct"`
		BusiestDay string `json:"busiestDay"`
	}
	if code := get(t, base+"/orders/summary?plantId="+id, &summary); code != http.StatusOK {
		t.Fatalf("status = %d", code)
	}
	if summary.Count != 4 || summary.TopProduct != "测试产品" || summary.BusiestDay == "" {
		t.Fatalf("summary = %+v", summary)
	}
}
