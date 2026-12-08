#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod support;

use std::path::Path;
use std::process::Output;

use support::{INVOICE_LOAD, ORDER_LOAD, ORDER_SAVE, parse_stdout, run_digua, write_report};

fn run_query(report_directory: &Path, arguments: &[&str]) -> Result<Output, String> {
    let query_arguments: Vec<&str> = ["query"]
        .into_iter()
        .chain(arguments.iter().copied())
        .collect();

    run_digua(report_directory, &query_arguments)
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
