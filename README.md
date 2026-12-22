# 量潮工厂中心

一家工厂对外的入口：这家厂做什么、产能在哪、怎么找到它。线上地址预留 <https://plant.quanttide.com>。

## 概述

对外呈现工厂中心：一页讲清这家工厂做什么、给谁供货、怎么联系。端位（site／lite／studio／provider／cli）随课程逐课长出来，不在初始化阶段铺开。

## 目录结构

```
qtplant/
├── src/site/              # 站点源码（宣传页与工厂数据规范，随第一课建立）
├── manifests/terraform/   # 部署基础设施（OSS 桶 + CDN，随站点一起建立）
└── .github/workflows/     # 部署流水线（site/* tag 触发）
```

## 许可

[Apache-2.0](LICENSE)
