#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

use std::path::Path;
use std::process::{Command, Output};

use serde_json::{Value, json};

const UPDATE_API: &str = "cs:Api:M:Shop.OrderController.Update";
const ORDER_LOAD: &str = "cs:Api:M:Shop.OrderService.Load";
const INVOICE_LOAD: &str = "cs:Api:M:Shop.InvoiceService.Load";
const ORDER_SAVE: &str = "cs:Api:M:Shop.OrderRepository.Save";

fn build_symbol(id: &str, name: &str, route: Option<&str>) -> Value {
    let mut symbol = json!({
        "id": id,
        "kind": "method",
        "name": name,
        "location": { "path": "Shop.cs", "start_line": 1, "end_line": 2 },
        "body_hash": "same",
    });

    if let Some(http_route) = route {
        symbol["entrypoint"] = json!({ "kind": "http", "route": http_route });
    }

    symbol
}

fn build_call(from: &str, to: &str) -> Value {
    json!({ "from": from, "to": to, "kind": "calls", "resolution": "exact" })
}

fn build_shop_snapshot() -> Value {
    json!({
        "schema_version": 1,
        "revision": "head",
        "extractor": { "id": "test", "version": "0" },
        "projects": [],
        "symbols": [
            build_symbol(UPDATE_API, "OrderController.Update", Some("PUT /orders/{id}")),
            build_symbol(ORDER_LOAD, "OrderService.Load", None),
            build_symbol(INVOICE_LOAD, "InvoiceService.Load", None),
            build_symbol(ORDER_SAVE, "OrderRepository.Save", None),
        ],
        "edges": [build_call(UPDATE_API, ORDER_LOAD), build_call(ORDER_LOAD, ORDER_SAVE)],
        "db_access": [{ "from": ORDER_SAVE, "sql": "UPDATE orders SET total = 1" }],
        "unresolved": [],
    })
}

fn write_report(report_directory: &Path) -> Result<(), String> {
    let snapshot_text = build_shop_snapshot().to_string();

    std::fs::write(report_directory.join("head-snapshot.json"), snapshot_text)
        .map_err(|error| error.to_string())
}

fn run_query(report_directory: &Path, arguments: &[&str]) -> Result<Output, String> {
    Command::new(env!("CARGO_BIN_EXE_digua"))
        .arg("query")
        .args(arguments)
        .arg("--report")
        .arg(report_directory)
        .output()
        .map_err(|error| error.to_string())
}

fn parse_stdout(output: &Output) -> Result<Value, String> {
    serde_json::from_slice(&output.stdout).map_err(|error| error.to_string())
}

#[test]
fn query_impact_prints_entrypoints_as_json() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_query(report.path(), &["impact", "OrderService.Load"]).unwrap();
    let answer = parse_stdout(&output).unwrap();

    assert_eq!(output.status.code(), Some(0));
    assert_eq!(answer["symbol"]["id"], ORDER_LOAD);
    assert_eq!(answer["entrypoints"][0]["route"], "PUT /orders/{id}");
    assert_eq!(answer["tables"][0]["table"], "orders");
}

#[test]
fn ambiguous_name_exits_with_the_candidates() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_query(report.path(), &["impact", "Load"]).unwrap();
    let candidates = parse_stdout(&output).unwrap();
    let candidate_ids: Vec<&str> = candidates["candidates"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|candidate| candidate["id"].as_str())
        .collect();

    assert_eq!(output.status.code(), Some(2));
    assert_eq!(candidate_ids, [INVOICE_LOAD, ORDER_LOAD]);
}

#[test]
fn missing_report_says_which_file_is_missing() {
    let report = tempfile::tempdir().unwrap();
    let output = run_query(report.path(), &["table", "orders"]).unwrap();
    let message = String::from_utf8_lossy(&output.stderr);

    assert_eq!(output.status.code(), Some(1));
    assert!(message.contains("head-snapshot.json"), "{message}");
}

#[test]
fn table_query_lists_who_writes_the_table() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_query(report.path(), &["table", "orders"]).unwrap();
    let users = parse_stdout(&output).unwrap();

    assert_eq!(users[0]["symbol"]["id"], ORDER_SAVE);
    assert_eq!(users[0]["operations"][0], "UPDATE");
}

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
