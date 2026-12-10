#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod support;

use serde_json::json;
use support::{ORDER_LOAD, parse_stdout, run_digua, run_digua_in_locale, write_report};

#[test]
fn note_add_then_list_returns_it() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let added = run_digua(
        report.path(),
        &[
            "note",
            "add",
            "--target",
            "table:orders",
            "--text",
            "只有 Save 會寫",
        ],
    )
    .unwrap();
    let listed = run_digua(report.path(), &["note", "list"]).unwrap();
    let notes = parse_stdout(&listed).unwrap();

    assert_eq!(added.status.code(), Some(0));
    assert_eq!(notes[0]["id"], "n1");
    assert_eq!(notes[0]["target"], json!({ "table": "orders" }));
    assert_eq!(notes[0]["author"], "agent");
    assert_eq!(notes[0]["text"], "只有 Save 會寫");
}

#[test]
fn note_target_resolves_a_method_name() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let added = run_digua(
        report.path(),
        &[
            "note",
            "add",
            "--target",
            "OrderService.Load",
            "--text",
            "這裡會被兩支 API 用到",
        ],
    )
    .unwrap();
    let ambiguous = run_digua(
        report.path(),
        &["note", "add", "--target", "Load", "--text", "?"],
    )
    .unwrap();
    let note = parse_stdout(&added).unwrap();

    assert_eq!(note["target"], json!({ "symbol": ORDER_LOAD }));
    assert_eq!(ambiguous.status.code(), Some(2));
}

#[test]
fn note_remove_drops_only_that_note() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();
    run_digua(
        report.path(),
        &["note", "add", "--target", "table:orders", "--text", "a"],
    )
    .unwrap();
    run_digua(
        report.path(),
        &["note", "add", "--target", "table:orders", "--text", "b"],
    )
    .unwrap();

    let removed = run_digua(report.path(), &["note", "remove", "n1"]).unwrap();
    let listed = run_digua(report.path(), &["note", "list"]).unwrap();
    let notes = parse_stdout(&listed).unwrap();

    assert_eq!(removed.status.code(), Some(0));
    assert_eq!(notes.as_array().map(Vec::len), Some(1));
    assert_eq!(notes[0]["id"], "n2");
}

#[test]
fn context_without_a_viewer_says_so() {
    let report = tempfile::tempdir().unwrap();
    let output = run_digua(report.path(), &["context"]).unwrap();

    assert_eq!(
        parse_stdout(&output).unwrap(),
        json!({ "mode": null, "report": report.path().display().to_string() })
    );
}

#[test]
fn context_as_text_follows_the_terminal_locale() {
    let report = tempfile::tempdir().unwrap();
    let arguments = ["context", "--format", "text"];
    let chinese = run_digua_in_locale(report.path(), &arguments, "zh_TW.UTF-8").unwrap();
    let english = run_digua_in_locale(report.path(), &arguments, "C.UTF-8").unwrap();

    let report_line = format!("report: {}\n", report.path().display());

    assert_eq!(
        String::from_utf8_lossy(&chinese.stdout),
        format!("mode: （無）\n{report_line}")
    );
    assert_eq!(
        String::from_utf8_lossy(&english.stdout),
        format!("mode: (none)\n{report_line}")
    );
}
