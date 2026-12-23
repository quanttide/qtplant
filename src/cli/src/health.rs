//! `/healthz` 的解析与展示：一行 `ok <version>`。

use serde_json::Value;

/// `/healthz` 的回应摘要。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Health {
    pub status: String,
    pub version: String,
}

impl Health {
    /// 终端输出：`ok 0.2.2` 这种一行。
    pub fn render(&self) -> String {
        format!("{} {}", self.status, self.version)
    }
}

/// 解析 `/healthz` 原文；失败时返回一句人话原因。
pub fn parse(raw: &str) -> Result<Health, String> {
    let value: Value =
        serde_json::from_str(raw).map_err(|error| format!("解析失败（{}）", error))?;
    let object = value
        .as_object()
        .ok_or_else(|| "健康检查应为 JSON 对象".to_string())?;
    let version = object
        .get("version")
        .and_then(scalar)
        .ok_or_else(|| "缺 version 字段".to_string())?;
    let status = object
        .get("status")
        .and_then(scalar)
        .unwrap_or_else(|| "ok".to_string());
    Ok(Health { status, version })
}

/// 取字符串或数字字段的文本形式。
fn scalar(value: &Value) -> Option<String> {
    match value {
        Value::String(text) => Some(text.clone()),
        Value::Number(number) => Some(number.to_string()),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_status_and_version() {
        let health = parse(r#"{"status":"ok","version":"0.2.2"}"#).unwrap();
        assert_eq!(health.render(), "ok 0.2.2");
    }

    #[test]
    fn status_defaults_to_ok() {
        let health = parse(r#"{"version":"0.2.2"}"#).unwrap();
        assert_eq!(health.render(), "ok 0.2.2");
    }

    #[test]
    fn numeric_version_is_accepted() {
        let health = parse(r#"{"status":"ok","version":3}"#).unwrap();
        assert_eq!(health.render(), "ok 3");
    }

    #[test]
    fn non_json_body_is_rejected_with_reason() {
        let error = parse("<html>gateway</html>").unwrap_err();
        assert!(error.contains("解析失败"), "{}", error);
    }

    #[test]
    fn missing_version_is_rejected_with_reason() {
        let error = parse(r#"{"status":"ok"}"#).unwrap_err();
        assert!(error.contains("version"), "{}", error);
    }
}
