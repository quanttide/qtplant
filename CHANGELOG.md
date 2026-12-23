# Changelog

## [Unreleased]

- 初始化仓库。
- 许可：代码仓采用 Apache-2.0（领域仓与简介仓仍 CC BY 4.0）。
- 五端初始化（各自首个 alpha）：`src/site`（样例工厂数据 plants.json + schema.md + 一页静态宣传站）、`src/provider`（Go，工厂只读 + 订单写入 + 生产汇总，标准库 only）、`src/lite`（React + Vite + TS，工厂清单／详情下单／生产看板）、`src/studio`（Flutter，一页生产看板，带 web 平台文件）、`src/cli`（Rust，health／plant list／plant get）。
- 五条 CI：`site.yml`、`provider.yml`、`lite.yml`、`studio.yml`、`cli.yml`，按路径与 `*/v*` tag 触发。
