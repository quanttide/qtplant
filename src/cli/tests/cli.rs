//! 端到端：起一个本地假接口，跑二进制，验人话输出与退出码。
//! 不依赖真服务；每个用例自带一份路由。

use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::process::Command;
use std::thread;

const PLANTS_JSON: &str = r#"[
  {"id":"nanjing-valve","name":"南京阀门厂","capacity":"月产 2 万件","city":"南京"},
  {"id":"chuzhou-heater","name":"滁州暖气片厂","city":"滁州"}
]"#;

const PLANT_JSON: &str = r#"{
  "id":"nanjing-valve",
  "name":"南京阀门厂",
  "capacity":"月产 2 万件",
  "products":["闸阀","球阀","止回阀"],
  "city":"南京",
  "address":"江宁区将军大道 88 号",
  "contact":"王工",
  "phone":"025 5555 0102"
}"#;

fn qtplant() -> Command {
    Command::new(env!("CARGO_BIN_EXE_qtplant"))
}

/// 起一个假接口：按给定路由逐条应答，返回基址。
fn start_mock(routes: Vec<(&'static str, u16, &'static str)>) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    thread::spawn(move || {
        for (path, status, body) in routes {
            let Ok((mut stream, _)) = listener.accept() else {
                return;
            };
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut request_line = String::new();
            let _ = reader.read_line(&mut request_line);
            let requested = request_line.split_whitespace().nth(1).unwrap_or("");
            let reason = match status {
                200 => "OK",
                404 => "Not Found",
                500 => "Internal Server Error",
                _ => "Unknown",
            };
            let response = if requested == path {
                format!(
                    "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                )
            } else {
                "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                    .to_string()
            };
            let _ = stream.write_all(response.as_bytes());
        }
    });
    format!("http://127.0.0.1:{port}")
}

fn run(base: &str, args: &[&str]) -> std::process::Output {
    qtplant()
        .args(args)
        .args(["--base-url", base])
        .env_remove("QTPLANT_API_BASE_URL")
        .output()
        .unwrap()
}

#[test]
fn health_prints_ok_and_version() {
    let base = start_mock(vec![(
        "/healthz",
        200,
        r#"{"status":"ok","version":"0.2.2"}"#,
    )]);
    let output = run(&base, &["health"]);
    assert!(
        output.status.success(),
        "stderr: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "ok 0.2.2");
}

#[test]
fn plant_list_prints_names_and_capacity_without_raw_json() {
    let base = start_mock(vec![("/plants", 200, PLANTS_JSON)]);
    let output = run(&base, &["plant", "list"]);
    assert!(
        output.status.success(),
        "stderr: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let stdout = String::from_utf8_lossy(&output.stdout);
    assert!(stdout.contains("厂名"), "{}", stdout);
    assert!(stdout.contains("南京阀门厂"), "{}", stdout);
    assert!(stdout.contains("月产 2 万件"), "{}", stdout);
    assert!(stdout.contains("滁州暖气片厂"), "{}", stdout);
    assert!(stdout.contains("待确认"), "没写产能的那家应显示待确认");
    assert!(stdout.contains("共 2 家"), "{}", stdout);
    assert!(!stdout.contains('{'), "不该打印原始 JSON: {}", stdout);
}

#[test]
fn plant_get_prints_human_detail_with_products() {
    let base = start_mock(vec![("/plants/nanjing-valve", 200, PLANT_JSON)]);
    let output = run(&base, &["plant", "get", "nanjing-valve"]);
    assert!(
        output.status.success(),
        "stderr: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let stdout = String::from_utf8_lossy(&output.stdout);
    assert!(stdout.starts_with("南京阀门厂 · 南京"), "{}", stdout);
    assert!(stdout.contains("地址"), "{}", stdout);
    assert!(stdout.contains("产品  闸阀、球阀、止回阀"), "{}", stdout);
    assert!(stdout.contains("电话  025 5555 0102"), "{}", stdout);
    assert!(!stdout.contains('{'), "不该打印原始 JSON: {}", stdout);
}

#[test]
fn plant_get_404_says_no_such_plant_and_exits_three() {
    let base = start_mock(vec![("/plants/nope", 404, r#"{"error":"not found"}"#)]);
    let output = run(&base, &["plant", "get", "nope"]);
    assert_eq!(output.status.code(), Some(3), "404 应以退出码 3 收尾");
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains("没这家厂"), "{}", stderr);
}

#[test]
fn non_json_body_is_reported_as_such() {
    let base = start_mock(vec![("/healthz", 200, "<html>gateway</html>")]);
    let output = run(&base, &["health"]);
    assert_eq!(output.status.code(), Some(2), "返回体不是 JSON 应退出 2");
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains("不是预期的 JSON"), "{}", stderr);
}

#[test]
fn http_500_is_reported_as_http_failure() {
    let base = start_mock(vec![("/plants", 500, r#"{"error":"boom"}"#)]);
    let output = run(&base, &["plant", "list"]);
    assert_eq!(output.status.code(), Some(2), "HTTP 500 应退出 2");
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains("HTTP 500"), "{}", stderr);
}

#[test]
fn unreachable_service_is_reported_as_such() {
    // 占个端口再放掉，拿到一个没人听的地址。
    let port = {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        listener.local_addr().unwrap().port()
    };
    let output = run(&format!("http://127.0.0.1:{port}"), &["health"]);
    assert_eq!(output.status.code(), Some(2), "连不上应退出 2");
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains("连不上"), "{}", stderr);
}
