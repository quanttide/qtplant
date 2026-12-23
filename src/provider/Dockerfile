# qtplant provider：多阶段构建，最终镜像只带二进制与工厂数据。
#
# 构建上下文是仓库根（docker build -f src/provider/Dockerfile .）：
# 工厂数据的唯一事实源是 src/site/data/plants.json，构建时拷进镜像 /data/plants.json。
# FC 上没有外挂卷，所以数据随镜像走；增改一家厂要重发一次镜像。
#
# src/site/data/plants.json 可能还没随站点课建出来：构建阶段用 src/site/ 整目录拷入，
# 文件缺失时退化为空数组 []，镜像仍可构建、服务照常起（/plants 为空），不阻断 provider 上线。
# 一旦站点文件存在，就会按原样打进去。
#
# 无第三方依赖，go.mod 之外没有 go.sum，构建不需要 git。

FROM golang:1.26-alpine AS build

# 版本段来自镜像 tag（CI 由 build-arg 注入）
ARG VERSION=dev

WORKDIR /src

COPY src/provider/go.mod ./
COPY src/provider/ ./

RUN CGO_ENABLED=0 GOOS=linux go build -trimpath \
  -ldflags="-s -w -X github.com/quanttide/qtplant-provider/internal/version.Version=${VERSION}" \
  -o /out/qtplant-server ./cmd/server

# 数据（缺失则退化为空数组），放到最终镜像读取的 /out/data/plants.json
COPY src/site/ /site/
RUN mkdir -p /out/data \
 && if [ -f /site/data/plants.json ]; then cp /site/data/plants.json /out/data/plants.json; \
    else echo '[]' > /out/data/plants.json; fi

FROM alpine:3.20

# tzdata 是 TZ 生效的前提：alpine 默认没有时区库，Go 会退回 UTC，
# 「下单最多的一天」就会拿 UTC 日期当作本地日期（东八区 0 点下的单落到前一天）。
RUN apk add --no-cache tzdata \
 && addgroup -S app && adduser -S -G app app

COPY --from=build /out/qtplant-server /usr/local/bin/qtplant-server
COPY --from=build /out/data/plants.json /data/plants.json

USER app

ENV QTPLANT_PORT=8080 \
    QTPLANT_PLANTS_FILE=/data/plants.json \
    TZ=Asia/Shanghai

EXPOSE 8080

ENTRYPOINT ["/usr/local/bin/qtplant-server"]
