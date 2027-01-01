//! 功能：用指令查報告
//! 規則：可以改用一般文字輸出，給人直接看

use crate::fixtures::query::run_query;
use crate::fixtures::sample_report::write_report;

/// 加上 `--format text`，輸出不是 JSON，而是一行一個欄位
#[test]
fn text_format_is_readable_without_json() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_query(
        report.path(),
        &["route", "PUT /orders/{id}", "--format", "text"],
    )
    .unwrap();
    let text = String::from_utf8_lossy(&output.stdout);

    assert_eq!(output.status.code(), Some(0));
    assert!(
        text.contains("entry_id: cs:Api:M:Shop.OrderController.Update"),
        "{text}"
    );
    assert!(!text.trim_start().starts_with('{'), "{text}");
}
