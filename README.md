# 量潮工厂中心

一家工厂对外的入口：这家厂做什么、产能在哪、怎么找到它，以及车间每天下多少单。

短名 `plant` 用在代码与目录里，长名 `manufacturing-management` 用在文档与语境仓。

## 端位

| 端位 | 路径 | 干什么 | 怎么起 |
|------|------|--------|--------|
| site | `src/site/` | 宣传站与工厂数据规范（`data/plants.json` + `schema.md`），纯静态无构建 | 进 `src/site` 跑 `python3 -m http.server` |
| lite | `src/lite/` | 手机上看的工厂清单、工厂详情下单、生产看板三数 | `npm install && npm run dev` |
| studio | `src/studio/` | 工厂工作台：一页生产看板（三个数大字），带 Web 平台文件 | `flutter run --dart-define=QTPLANT_API_BASE_URL=…` |
| provider | `src/provider/` | 接口端：工厂只读、订单写入、生产汇总（Go，只用标准库） | `go run ./cmd/server` |
| cli | `src/cli/` | 命令行：`qtplant health`、`qtplant plant list`、`qtplant plant get <id>` | `cargo install --path .` |

四个代码端共用一份接口契约：`GET /healthz`、`GET /version`、`GET /plants`、`GET /plants/{id}`、`POST /orders`、`GET /orders?plantId=`、`GET /orders/summary?plantId=`；错误体统一 `{"error":"…"}`。lite 缺省打 `http://localhost:8080`，studio 与 cli 各自用 `--dart-define` 与 `QTPLANT_API_BASE_URL` 覆盖，provider 读 `QTPLANT_PLANTS_FILE`（缺省 `../site/data/plants.json`）。

## 目录结构

```
qtplant/
├── src/site/              # 宣传站 + 工厂数据规范（唯一事实源 data/plants.json）
├── src/lite/              # 工厂 Lite（React + Vite + TS）
├── src/studio/            # 工厂工作台（Flutter，含 web 平台文件）
├── src/provider/          # 接口端（Go，标准库 only）
├── src/cli/               # 命令行（Rust，clap）
└── .github/workflows/     # 五条 CI：按路径与 */v* tag 触发构建与测试
```

## 收录一家新厂

按 `src/site/data/schema.md` 写进 `src/site/data/plants.json`；provider 直接读这份文件，改完重启接口即可见。现在文件里那两家是 `demo-` 开头的虚构样例，等第一家真实工厂替换。

## 线上地址

| 形态 | 地址 | 内容 |
|------|------|------|
| 宣传站 | <https://plant.quanttide.com> | 工厂中心宣传页与工厂页 |
| Lite | <https://lite.plant.quanttide.com> | 手机上看的工厂清单、详情下单、生产看板 |
| Studio（Web） | <https://studio.plant.quanttide.com> | Flutter 工作台的 Web 版 |
| 接口 | <https://api.quanttide.com/qtplant> | provider 经**标准 API 网关**暴露（路由登记在 `quanttide-platform` 的 `scripts/api-gateway/deploy.sh` 的 `/qtplant/*` 段）；前端与课程示例一律走网关地址，不直连 FC 域名 |

三个 CDN 域名各有一张证书（`*.quanttide.com` 只覆盖一级子域，`lite.plant` / `studio.plant` 是二级子域，必须单签）：续期后跑 `bash scripts/configure-cdn-cert.sh`。

## 许可

[Apache-2.0](LICENSE)
