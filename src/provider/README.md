# qtplant-provider

qtplant 的数据面。两块，口径刻意分得很清：

- **工厂只读**：启动时把 `src/site/data/plants.json` 读进内存，字段**原样下发**——不重命名字段、不增减字段，站点那边改什么接口就透出什么。事实源只有那一份文件，provider 不回写、不另存一份。
- **订单只写内存**：`POST /orders` 追加一条，进程内有效，**重启即清空**。不落盘、不对账、不接支付——真单据以工厂自己的生产系统为准，这里只是「这一批要做什么」的聚合视图，供教学与演示。

只依赖 Go 标准库（`net/http`、`encoding/json`、`sync`），无第三方模块，无 `go.sum`。

## 运行

```bash
cd src/provider

# 缺省：监听 8080，工厂数据取 ../site/data/plants.json
# （站点那份文件还没建时，给个自备 JSON：QTPLANT_PLANTS_FILE=/path/to/plants.json）
go run ./cmd/server

# 指定端口与数据文件（从别的目录启动时给绝对路径）
QTPLANT_PORT=8099 \
QTPLANT_PLANTS_FILE="$(pwd)/../site/data/plants.json" \
go run ./cmd/server
```

### 环境变量

| 变量 | 默认 | 说明 |
|------|------|------|
| `QTPLANT_PORT` | `8080` | 监听端口；值里已带冒号（如 `:8080`）则原样使用 |
| `QTPLANT_PLANTS_FILE` | `../site/data/plants.json` | 工厂数据文件，按进程工作目录解析；缺省值指望在 `src/provider` 下启动 |

启动即校验数据：文件缺失、JSON 非法、不是数组、`id` 缺失或重复都直接退出，不带半份数据上线。

## 路由

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/healthz` | `{"status":"ok","version":"dev"}` |
| GET | `/version` | `{"version":"dev"}` |
| GET | `/plants` | `{"plants":[…]}`，工厂数组，字段与 `plants.json` 原文一致 |
| GET | `/plants/{id}` | 单个工厂（原文对象）；不存在回 404 |
| POST | `/orders` | 下单，201 回 `{"order":{…,"id":"ord-1","createdAt":"…"}}` |
| GET | `/orders?plantId=` | `{"orders":[…]}`；不带 `plantId` 给全量 |
| GET | `/orders/summary?plantId=` | 该厂汇总：`{"plantId":…,"count":件数,"topProduct":"…","busiestDay":"YYYY-MM-DD"}` |

错误体统一是 `{"error":"…"}`。

### 下单

```bash
curl -sS -X POST localhost:8080/orders \
  -H 'Content-Type: application/json' \
  -d '{"plantId":"plant-ningbo","items":[{"product":"精密齿轮","qty":2,"unitPrice":12}],"dueDate":"2026-12-31"}'
```

- `id` 进程内自增，形如 `ord-1`；`createdAt` 是 RFC3339（本地时区带偏移）。
- 缺 `plantId`、`items` 为空、某行没有 `product`、`qty` 不是正数或 `unitPrice` 为负，都回 400。
- `POST /orders` 不校验工厂是否存在：工厂目录是只读事实源，订单表只关心 `plantId` 这个键。
- `dueDate` 原样存原样回，不校验格式（业务上是一个交付日期字符串）。

### 聚合口径

- `count`：该厂所有订单的 `qty` 之和（件数，不是单数）。
- `topProduct`：按 `qty` 合计最多的产品名；并列取字典序更小者。
- `busiestDay`：单量最多的一天（按 `createdAt` 的**本地时区**取日期，格式 `YYYY-MM-DD`）；并列取更早的一天。镜像里设了 `TZ=Asia/Shanghai` 并装了 `tzdata`，否则 alpine 会退回 UTC，东八区凌晨的单会落到前一天。
- 该厂没有订单时：`count` 为 `0`，`topProduct`、`busiestDay` 为空串。
- 缺 `plantId` 查询参数时 `summary` 回 400。

## 测试

```bash
gofmt -l . && go build ./... && go vet ./... && go test ./...
```

- `internal/store`：读文件 / 读内存字节、字段原样保留（不重命名、缺省字段不补出）、`id` 校验、`List` 返回副本。
- `internal/order`：`id` 与 `createdAt`、入参校验、深拷贝、按厂过滤、summary 的件数 / 头名 / 最忙一天与并列规则、本地时区取日、8×25 并发下单。
- `cmd/server`：端到端 httptest。主体用例写一份自带的测试用 `plants.json` 到临时目录，不依赖 site 端进度：断言 `/plants` 条数与文件一致、字段原样、下单后 summary 的 `count` / `topProduct` / `busiestDay` 对得上。另有一例 `TestRealPlantsFile` 读真 `src/site/data/plants.json`，文件不存在时 `t.Skip`。

## 镜像

`Dockerfile` 多阶段构建，`CGO_ENABLED=0`，最终镜像带二进制与工厂数据（`/data/plants.json`）。构建上下文是**仓库根**：

```bash
# 在仓库根执行
docker build -f src/provider/Dockerfile -t qtplant-provider .
docker run --rm -p 8080:8080 qtplant-provider
```

- 数据来自 `src/site/data/plants.json`，构建时打进镜像。**该文件尚未随站点课建立时**，构建阶段会退化为空数组 `[]`（镜像仍能构建、服务能起，`/plants` 返回 `[]`）；等站点文件有了，重新构建就会按原样打进去。
- 镜像里 `QTPLANT_PLANTS_FILE=/data/plants.json`；换端口用 `-e QTPLANT_PORT=…`。
- 版本号由 `ARG VERSION` 经 `-ldflags -X …/internal/version.Version` 注入；本地 `go run` 为 `dev`。
