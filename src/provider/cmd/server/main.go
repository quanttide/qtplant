// qtplant-provider：量潮工厂中心的数据面。
//
// 两块：工厂只读（读 src/site/data/plants.json，事实源就是站点那份文件），
// 订单只写内存（重启即清空，不落盘、不对账）。
//
// 只依赖 Go 标准库。
//
// 环境变量：
//
//	QTPLANT_PORT        监听端口，缺省 8080
//	QTPLANT_PLANTS_FILE 工厂数据文件，缺省 ../site/data/plants.json（相对进程工作目录，
//	                    即 src/provider 下启动时指向 src/site/data/plants.json）
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/quanttide/qtplant-provider/internal/api"
	"github.com/quanttide/qtplant-provider/internal/order"
	"github.com/quanttide/qtplant-provider/internal/store"
	"github.com/quanttide/qtplant-provider/internal/version"
)

const (
	defaultPort       = "8080"
	defaultPlantsFile = "../site/data/plants.json"
)

func main() {
	if err := run(); err != nil {
		log.Fatalf("qtplant-provider: %v", err)
	}
}

func run() error {
	plantsFile := envOr("QTPLANT_PLANTS_FILE", defaultPlantsFile)
	catalog, err := store.New(plantsFile)
	if err != nil {
		return err
	}

	srv := &http.Server{
		Addr:              listenAddr(),
		Handler:           api.New(catalog, order.NewBook()).Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	errCh := make(chan error, 1)
	go func() {
		log.Printf("qtplant-provider %s listening on %s (plants: %s, %d 家厂)",
			version.Version, srv.Addr, plantsFile, catalog.Len())
		errCh <- srv.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
		log.Printf("qtplant-provider: shutting down")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		return srv.Shutdown(shutdownCtx)
	}
}

// listenAddr 把 QTPLANT_PORT 拼成监听地址；值里已经带冒号就原样用。
func listenAddr() string {
	port := envOr("QTPLANT_PORT", defaultPort)
	if strings.Contains(port, ":") {
		return port
	}
	return ":" + port
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}
