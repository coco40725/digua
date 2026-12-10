#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod support;

use serde_json::{Value, json};
use support::{ORDER_LOAD, ORDER_SAVE, UPDATE_API, parse_stdout, run_digua, write_report};

fn read_saved_view(report_directory: &std::path::Path, name: &str) -> Value {
    let view_path = report_directory.join("views").join(format!("{name}.json"));
    let view_text = std::fs::read_to_string(view_path).unwrap_or_default();

    serde_json::from_str(&view_text).unwrap_or(Value::Null)
}

#[test]
fn feature_view_is_saved_with_the_resolved_seed_and_its_counts() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &[
            "view",
            "feature",
            "--seed",
            "OrderService.Load",
            "--name",
            "orders",
        ],
    )
    .unwrap();
    let answer = parse_stdout(&output).unwrap();
    let saved = read_saved_view(report.path(), "orders");

    assert_eq!(output.status.code(), Some(0));
    assert_eq!(
        answer["seeds"],
        json!([{ "target": "OrderService.Load", "nodes": [ORDER_LOAD] }])
    );
    assert_eq!(
        (
            answer["node_count"].as_u64(),
            answer["entrypoint_count"].as_u64(),
            answer["resource_count"].as_u64()
        ),
        (Some(4), Some(1), Some(1))
    );
    assert_eq!(answer["truncated"], false);
    assert!(answer["path"].as_str().unwrap().ends_with("orders.json"));
    assert_eq!(saved["kind"], "feature");
    assert_eq!(saved["feature"]["entrypoints"], json!([UPDATE_API]));
}

#[test]
fn seeds_can_be_a_table_and_a_route_together() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &[
            "view",
            "feature",
            "--seed",
            "table:orders",
            "--seed",
            "PUT /orders/{id}",
        ],
    )
    .unwrap();
    let saved = read_saved_view(report.path(), "feature");

    assert_eq!(output.status.code(), Some(0));
    assert_eq!(
        saved["feature"]["seeds"][0]["nodes"],
        json!(["table:orders"])
    );
    assert_eq!(saved["feature"]["seeds"][1]["nodes"], json!([UPDATE_API]));
    assert!(
        saved["nodes"]
            .as_array()
            .unwrap()
            .iter()
            .any(|node| node["id"] == ORDER_SAVE)
    );
}

#[test]
fn ambiguous_seed_lists_candidates_with_exit_code_two_and_saves_nothing() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &[
            "view",
            "feature",
            "--seed",
            "OrderService.Load",
            "--seed",
            "Load",
        ],
    )
    .unwrap();
    let answer = parse_stdout(&output).unwrap();

    assert_eq!(output.status.code(), Some(2));
    assert_eq!(answer["seed"], "Load");
    assert_eq!(answer["candidates"].as_array().map(Vec::len), Some(2));
    assert!(!report.path().join("views").exists());
}

#[test]
fn unknown_seed_or_unsafe_name_fails_without_saving() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let unknown = run_digua(report.path(), &["view", "feature", "--seed", "NoSuchThing"]).unwrap();
    let unsafe_name = run_digua(
        report.path(),
        &[
            "view",
            "feature",
            "--seed",
            "OrderService.Load",
            "--name",
            "../outside",
        ],
    )
    .unwrap();

    assert_eq!(unknown.status.code(), Some(1));
    assert_eq!(unsafe_name.status.code(), Some(1));
    assert!(!report.path().join("views").exists());
    assert!(!report.path().join("outside.json").exists());
}

#[test]
fn query_search_offers_seeds_that_view_feature_accepts() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let searched = run_digua(report.path(), &["query", "search", "order"]).unwrap();
    let candidates = parse_stdout(&searched).unwrap();
    let route_seed = candidates["entrypoints"]["candidates"][0]["seed"]
        .as_str()
        .unwrap()
        .to_owned();
    let table_seed = candidates["tables"]["candidates"][0]["seed"]
        .as_str()
        .unwrap()
        .to_owned();
    let output = run_digua(
        report.path(),
        &[
            "view",
            "feature",
            "--seed",
            &route_seed,
            "--seed",
            &table_seed,
        ],
    )
    .unwrap();

    assert_eq!(searched.status.code(), Some(0));
    assert_eq!(
        (route_seed.as_str(), table_seed.as_str()),
        ("PUT /orders/{id}", "table:orders")
    );
    assert_eq!(output.status.code(), Some(0));
}
