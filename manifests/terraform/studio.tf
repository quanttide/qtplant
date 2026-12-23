# =============================================================================
# studio 端静态托管桶 + CDN + DNS（studio.plant.quanttide.com）
#
# studio 是 Flutter 应用：发布形态是 `flutter build web --release` 的产物
# （`build/web/`，见 .github/workflows/deploy-studio.yml，`studio/*` tag 触发）。
#
# 说明：
#   - 桌面端不在线上发布；这里只发 Web 一份，供手机与浏览器直接打开看板。
#   - SPA 回退：Flutter Web 的产物是静态文件 + assets，没有前端路由，
#     所以 error_document 用 404.html 之外仍指 index.html（拉到不存在路径也回到看板）。
#   - 私有回源、证书口径同 cdn.tf / lite.tf。
# =============================================================================

resource "alicloud_oss_bucket" "studio" {
  bucket        = "qtplant-studio"
  storage_class = "Standard"

  website {
    index_document = "index.html"
    error_document = "index.html"
  }

  tags = {
    App = "qtplant-studio"
    Env = "production"
  }
}

resource "alicloud_cdn_domain_new" "studio" {
  domain_name = "studio.plant.quanttide.com"
  cdn_type    = "web"
  scope       = "global"

  sources {
    content  = format("%s.%s", alicloud_oss_bucket.studio.bucket, alicloud_oss_bucket.studio.extranet_endpoint)
    type     = "oss"
    port     = 80
    priority = 20
  }
}

resource "alicloud_cdn_domain_config" "studio_private_back" {
  domain_name   = alicloud_cdn_domain_new.studio.domain_name
  function_name = "l2_oss_key"
  function_args {
    arg_name  = "private_oss_auth"
    arg_value = "on"
  }
}

# 只把根路径回源到 /index.html（私有回源下 OSS 静态托管的绕法）。
# 不要写成「非 assets 一律回 index.html」——Flutter Web 没有前端路由，
# 那条正则会把 /main.dart.js、/version.json 这些资源也改写掉，
# 整站所有路径都回同一份 HTML，页面直接白屏（实测踩过）。
resource "alicloud_cdn_domain_config" "studio_root_rewrite" {
  domain_name   = alicloud_cdn_domain_new.studio.domain_name
  function_name = "back_to_origin_url_rewrite"
  function_args {
    arg_name  = "source_url"
    arg_value = "^/$"
  }
  function_args {
    arg_name  = "target_url"
    arg_value = "/index.html"
  }
  function_args {
    arg_name  = "flag"
    arg_value = "break"
  }
}

resource "alicloud_cdn_domain_config" "studio_https_force" {
  domain_name   = alicloud_cdn_domain_new.studio.domain_name
  function_name = "https_force"
  function_args {
    arg_name  = "enable"
    arg_value = "on"
  }
}

resource "alicloud_alidns_record" "studio" {
  domain_name = "quanttide.com"
  rr          = "studio.plant"
  type        = "CNAME"
  value       = alicloud_cdn_domain_new.studio.cname
  ttl         = 600
}
