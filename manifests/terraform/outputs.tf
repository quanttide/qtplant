output "site_bucket" {
  description = "站点发布分发桶（部署产物见 .github/workflows/deploy-site.yml）"
  value       = alicloud_oss_bucket.site.bucket
}

output "lite_bucket" {
  description = "lite 发布分发桶（部署产物见 .github/workflows/deploy-lite.yml）"
  value       = alicloud_oss_bucket.lite.bucket
}

output "lite_domain" {
  description = "lite 线上域名"
  value       = alicloud_cdn_domain_new.lite.domain_name
}

output "provider_function" {
  description = "provider 的 FC 函数名（网关 /qtplant/* 的来源）"
  value       = alicloud_fcv3_function.this.function_name
}
