# qtplant-cli

量潮工厂中心命令行工具：查接口活没活、列工厂、看单厂详情。输出面向人读，不打印原始 JSON。

## 安装

```bash
cargo install --path .
```

装完的二进制叫 `qtplant`。

## 命令

```bash
qtplant health                    # GET /healthz，输出 ok 与版本，如 "ok 0.2.2"
qtplant plant list                # GET /plants，两列表格：厂名、产能
qtplant plant get nanjing-valve   # GET /plants/nanjing-valve，输出该厂详情
```

`plant list` 是短表格，末行带总数；没写产能的厂显示「待确认」。
`plant get` 逐项印地址、产能、产品、联系人与电话，空着的字段不印；产品列表按「、」连成一行。
`plant get` 碰到 404 说「没这家厂」并以退出码 3 收尾。

### 基址

```bash
export QTPLANT_API_BASE_URL=http://localhost:8080   # 缺省就是这个
qtplant plant list --base-url https://plant.example.com
```

`--base-url` 优先于环境变量 `QTPLANT_API_BASE_URL`。

## 依赖的接口

| 命令 | 方法 | 路径 | 期望返回 |
|------|------|------|----------|
| `health` | GET | `/healthz` | JSON 对象，`{"status":"ok","version":"0.2.2"}` |
| `plant list` | GET | `/plants` | 工厂数组（或 `{"plants": [...]}`），含 `id`、`name`、`capacity` |
| `plant get` | GET | `/plants/{id}` | 单个工厂对象，含 `products` 等字段；不存在时 404 |

## 退出码

| 码 | 含义 |
|:--:|------|
| 0 | 跑通 |
| 2 | 用法或环境错：连不上、HTTP 非 404 失败、返回体不是 JSON |
| 3 | 目标缺席：没这家厂（404） |

## 开发

```bash
cargo build
cargo test          # 解析与格式化的单测 + 假接口的端到端用例
cargo clippy -- -D warnings
cargo fmt --check
```
