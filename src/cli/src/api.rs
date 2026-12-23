//! qtplant 接口访问：基址解析与 GET。
//!
//! 三类失败各有一句人话（连不上、HTTP 非 2xx、返回体不是 JSON），
//! 调用方只管往退出码上映射，不各自拼消息。

use std::fmt;
use std::time::Duration;

/// 缺省基址：本地容器里的服务。
pub const DEFAULT_BASE_URL: &str = "http://localhost:8080";
/// 覆盖基址的环境变量。
pub const BASE_URL_ENV: &str = "QTPLANT_API_BASE_URL";

/// 接口访问失败。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ApiError {
    /// 连不上：拒绝连接、DNS、超时。
    Unreachable { url: String, reason: String },
    /// 连上了，但状态码不是 2xx。
    Http { url: String, status: u16 },
    /// 返回体不是预期的 JSON（或字段形状不对）。
    NotJson { url: String, reason: String },
}

impl fmt::Display for ApiError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Unreachable { url, reason } => write!(f, "连不上 {}：{}", url, reason),
            Self::Http { url, status } => write!(f, "请求 {} 失败（HTTP {}）", url, status),
            Self::NotJson { url, reason } => {
                write!(f, "{} 返回的不是预期的 JSON：{}", url, reason)
            }
        }
    }
}

/// 基址取值顺序：`--base-url` > `QTPLANT_API_BASE_URL` > 缺省。
pub fn base_url(flag: Option<String>) -> String {
    flag.or_else(|| std::env::var(BASE_URL_ENV).ok())
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_BASE_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

/// 拼接口地址，基址末尾的斜杠不重复。
pub fn url(base: &str, path: &str) -> String {
    format!("{}{}", base.trim_end_matches('/'), path)
}

/// GET 一个接口，返回响应体原文；不解析、不打印。
pub fn get(url: &str) -> Result<String, ApiError> {
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(5))
        .timeout(Duration::from_secs(15))
        .build();
    match agent.get(url).call() {
        Ok(response) => response
            .into_string()
            .map_err(|error| ApiError::Unreachable {
                url: url.to_string(),
                reason: format!("读取响应失败：{}", error),
            }),
        Err(ureq::Error::Status(status, _)) => Err(ApiError::Http {
            url: url.to_string(),
            status,
        }),
        Err(ureq::Error::Transport(transport)) => Err(ApiError::Unreachable {
            url: url.to_string(),
            reason: transport_reason(url, &transport.to_string()),
        }),
    }
}

/// ureq 的传输错误自带一层 `{url}: `，剥掉免得「连不上」后面重复一遍地址。
fn transport_reason(url: &str, raw: &str) -> String {
    let prefix = format!("{}: ", url);
    raw.strip_prefix(&prefix).unwrap_or(raw).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flag_wins_and_trailing_slash_is_trimmed() {
        assert_eq!(
            base_url(Some("http://api.example.com/".into())),
            "http://api.example.com"
        );
    }

    #[test]
    fn default_base_url_is_localhost() {
        assert_eq!(DEFAULT_BASE_URL, "http://localhost:8080");
    }

    #[test]
    fn transport_reason_drops_duplicated_url() {
        let raw = "http://localhost:8080/healthz: Connection Failed: refused";
        assert_eq!(
            transport_reason("http://localhost:8080/healthz", raw),
            "Connection Failed: refused"
        );
        // 不带地址前缀的原文原样保留。
        assert_eq!(transport_reason("http://x/", "timeout"), "timeout");
    }

    #[test]
    fn url_joins_without_double_slash() {
        assert_eq!(
            url("http://localhost:8080/", "/healthz"),
            "http://localhost:8080/healthz"
        );
    }

    #[test]
    fn error_messages_stay_human() {
        let unreachable = ApiError::Unreachable {
            url: "http://localhost:8080/healthz".into(),
            reason: "Connection refused".into(),
        };
        assert!(unreachable.to_string().starts_with("连不上 "));

        let http = ApiError::Http {
            url: "http://localhost:8080/plants".into(),
            status: 500,
        };
        assert!(http.to_string().contains("HTTP 500"));

        let not_json = ApiError::NotJson {
            url: "http://localhost:8080/plants".into(),
            reason: "expected value".into(),
        };
        assert!(not_json.to_string().contains("不是预期的 JSON"));
    }
}
