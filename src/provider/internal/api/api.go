// Package api 用标准库 http.ServeMux（Go 1.22+ 路径模式）拼出 provider 的全部路由：
// 工厂只读、订单写入、经营汇总、健康检查。
//
// 错误体统一是 {"error":"…"}；成功体都带一个具名字段（plants / order / orders）
// 或就是裸值（健康检查、版本、summary）。
package api

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"

	"github.com/quanttide/qtplant-provider/internal/order"
	"github.com/quanttide/qtplant-provider/internal/store"
	"github.com/quanttide/qtplant-provider/internal/version"
)

// maxBodyBytes 是下单请求体上限：一张生产单撑不到 1 MiB。
const maxBodyBytes = 1 << 20

// Server 持有只读工厂目录与内存订单表。
type Server struct {
	plants *store.Catalog
	orders *order.Book
}

// New 组装一个 Server。
func New(plants *store.Catalog, orders *order.Book) *Server {
	return &Server{plants: plants, orders: orders}
}

// Handler 返回带全部路由的 http.Handler。
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.healthz)
	mux.HandleFunc("GET /version", s.version)
	mux.HandleFunc("GET /plants", s.listPlants)
	mux.HandleFunc("GET /plants/{id}", s.getPlant)
	mux.HandleFunc("POST /orders", s.createOrder)
	mux.HandleFunc("GET /orders", s.listOrders)
	mux.HandleFunc("GET /orders/summary", s.orderSummary)
	return mux
}

// GET /healthz → {"status":"ok","version":…}
func (s *Server) healthz(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{
		"status":  "ok",
		"version": version.Version,
	})
}

// GET /version → {"version":…}
func (s *Server) version(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"version": version.Version})
}

// GET /plants → {"plants":[…]}，字段与 plants.json 原文一致。
func (s *Server) listPlants(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"plants": s.plants.List()})
}

// GET /plants/{id} → 工厂本身；不存在回 404。
func (s *Server) getPlant(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	plant, ok := s.plants.Get(id)
	if !ok {
		writeError(w, http.StatusNotFound, "plant not found")
		return
	}
	writeJSON(w, http.StatusOK, plant)
}

// createOrderRequest 是 POST /orders 的请求体。
type createOrderRequest struct {
	PlantID string       `json:"plantId"`
	Items   []order.Item `json:"items"`
	DueDate string       `json:"dueDate"`
}

// POST /orders → 201 {"order":{…,"id":"ord-1","createdAt":"RFC3339"}}
func (s *Server) createOrder(w http.ResponseWriter, r *http.Request) {
	body := http.MaxBytesReader(w, r.Body, maxBodyBytes)
	defer body.Close()

	var req createOrderRequest
	dec := json.NewDecoder(body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}

	created, err := s.orders.Create(req.PlantID, req.Items, req.DueDate)
	if err != nil {
		switch {
		case errors.Is(err, order.ErrPlantRequired), errors.Is(err, order.ErrItemsRequired):
			writeError(w, http.StatusBadRequest, err.Error())
		case errors.Is(err, order.ErrInvalidItem):
			writeError(w, http.StatusBadRequest, err.Error())
		default:
			log.Printf("api: create order: %v", err)
			writeError(w, http.StatusInternalServerError, "order not saved")
		}
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"order": created})
}

// GET /orders?plantId=… → {"orders":[…]}；不带 plantId 给全量。
func (s *Server) listOrders(w http.ResponseWriter, r *http.Request) {
	plantID := r.URL.Query().Get("plantId")
	writeJSON(w, http.StatusOK, map[string]any{"orders": s.orders.List(plantID)})
}

// GET /orders/summary?plantId=… → 该厂聚合；缺 plantId 回 400。
func (s *Server) orderSummary(w http.ResponseWriter, r *http.Request) {
	plantID := r.URL.Query().Get("plantId")
	if plantID == "" {
		writeError(w, http.StatusBadRequest, "plantId required")
		return
	}
	writeJSON(w, http.StatusOK, s.orders.Summary(plantID))
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Printf("api: encode response: %v", err)
	}
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
