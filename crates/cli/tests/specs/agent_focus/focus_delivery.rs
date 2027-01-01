//! 功能：agent 聚焦
//! 規則：agent 設的焦點會送到畫面，清掉就恢復

use crate::fixtures::sample_report;
use crate::fixtures::serve::{fetch_path, start_server};

/// 聚焦 `OrderService.Load` 後，伺服器給畫面這個焦點；下 `digua focus --clear` 後就沒有了
#[test]
fn server_answers_null_until_digua_focus_writes_a_focus_and_again_after_clear() {
    let report = tempfile::tempdir().unwrap();

    sample_report::write_report(report.path()).unwrap();

    let server = start_server(report.path()).unwrap();
    let before = fetch_path(&server.address, "/api/focus", &server.address);
    let focused = sample_report::run_digua(
        report.path(),
        &["focus", "--seed", "OrderService.Load", "--name", "orders"],
    )
    .unwrap();
    let after = split_body(&fetch_path(&server.address, "/api/focus", &server.address));
    let cleared = sample_report::run_digua(report.path(), &["focus", "--clear"]).unwrap();
    let after_clear = fetch_path(&server.address, "/api/focus", &server.address);

    assert!(before.starts_with("HTTP/1.1 200"), "{before}");
    assert_eq!(split_body(&before), serde_json::Value::Null);
    assert_eq!(focused.status.code(), Some(0));
    assert_eq!(after["name"], "orders");
    assert_eq!(
        after["request"]["seeds"],
        serde_json::json!(["OrderService.Load"])
    );
    assert_eq!(cleared.status.code(), Some(0));
    assert_eq!(split_body(&after_clear), serde_json::Value::Null);
}

fn split_body(response: &str) -> serde_json::Value {
    let body = response.split_once("\r\n\r\n").map_or("", |(_, body)| body);

    serde_json::from_str(body).unwrap_or(serde_json::Value::Null)
}
