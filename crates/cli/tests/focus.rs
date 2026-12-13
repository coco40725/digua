#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod support;

use serde_json::{Value, json};
use support::{ORDER_LOAD, ORDER_SAVE, UPDATE_API, parse_stdout, run_digua, write_report};

fn read_saved_focus(report_directory: &std::path::Path) -> Value {
    let focus_text =
        std::fs::read_to_string(report_directory.join("focus.json")).unwrap_or_default();

    serde_json::from_str(&focus_text).unwrap_or(Value::Null)
}

#[test]
fn seed_focus_lists_the_cards_and_members_up_to_the_api_and_down_to_the_table() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &["focus", "--seed", "OrderService.Load", "--name", "orders"],
    )
    .unwrap();
    let answer = parse_stdout(&output).unwrap();
    let saved = read_saved_focus(report.path());

    assert_eq!(output.status.code(), Some(0));
    assert_eq!(
        saved["members"],
        json!([UPDATE_API, ORDER_SAVE, ORDER_LOAD, "table:orders"])
    );
    assert_eq!(
        saved["selected"],
        json!([{ "card": "cs:Shop.OrderService", "member": ORDER_LOAD }])
    );
    assert_eq!(saved["name"], "orders");
    assert_eq!(
        (
            answer["card_count"].as_u64(),
            answer["member_count"].as_u64()
        ),
        (Some(4), Some(4))
    );
    assert_eq!(answer["truncated"], false);
    assert_eq!(answer["unresolved"], json!([]));
    assert!(answer["path"].as_str().unwrap().ends_with("focus.json"));
    assert!(saved.get("edges").is_none());
}

#[test]
fn seeds_shown_cards_expanded_members_and_selections_combine() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &[
            "focus",
            "--seed",
            "table:orders",
            "--show",
            "card:cs:Shop.InvoiceService",
            "--expand",
            "OrderRepository.Save",
            "--select",
            "PUT /orders/{id}",
        ],
    )
    .unwrap();
    let saved = read_saved_focus(report.path());

    assert_eq!(output.status.code(), Some(0));
    assert!(
        saved["cards"]
            .as_array()
            .unwrap()
            .contains(&json!("cs:Shop.InvoiceService"))
    );
    assert_eq!(
        saved["selected"],
        json!([{ "card": "cs:Shop.OrderController", "member": UPDATE_API }])
    );
    assert_eq!(
        saved["request"],
        json!({
            "seeds": ["table:orders"],
            "show": ["card:cs:Shop.InvoiceService"],
            "expand": ["OrderRepository.Save"],
            "select": ["PUT /orders/{id}"],
        })
    );
}

#[test]
fn ambiguous_target_lists_candidates_with_exit_code_two_and_saves_nothing() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &["focus", "--seed", "OrderService.Load", "--expand", "Load"],
    )
    .unwrap();
    let answer = parse_stdout(&output).unwrap();

    assert_eq!(output.status.code(), Some(2));
    assert_eq!(
        (answer["target"].as_str(), answer["role"].as_str()),
        (Some("Load"), Some("expand"))
    );
    assert_eq!(answer["candidates"].as_array().map(Vec::len), Some(2));
    assert!(!report.path().join("focus.json").exists());
}

#[test]
fn unknown_card_fails_with_a_message_and_keeps_the_previous_focus() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let first = run_digua(report.path(), &["focus", "--seed", "OrderService.Load"]).unwrap();
    let unknown = run_digua(report.path(), &["focus", "--show", "card:cs:Shop.Nothing"]).unwrap();
    let message = String::from_utf8_lossy(&unknown.stderr);

    assert_eq!(first.status.code(), Some(0));
    assert_eq!(unknown.status.code(), Some(1));
    assert!(message.contains("card:cs:Shop.Nothing"), "{message}");
    assert_eq!(
        read_saved_focus(report.path())["request"]["seeds"],
        json!(["OrderService.Load"])
    );
}

#[test]
fn clear_removes_the_focus_and_cannot_be_mixed_with_targets() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    run_digua(report.path(), &["focus", "--seed", "OrderService.Load"]).unwrap();

    let mixed = run_digua(
        report.path(),
        &["focus", "--clear", "--seed", "OrderService.Load"],
    )
    .unwrap();
    let still_there = report.path().join("focus.json").exists();
    let cleared = run_digua(report.path(), &["focus", "--clear"]).unwrap();
    let cleared_again = run_digua(report.path(), &["focus", "--clear"]).unwrap();

    assert_ne!(mixed.status.code(), Some(0));
    assert!(still_there);
    assert_eq!(cleared.status.code(), Some(0));
    assert_eq!(parse_stdout(&cleared).unwrap()["cleared"], true);
    assert!(!report.path().join("focus.json").exists());
    assert_eq!(cleared_again.status.code(), Some(0));
}

#[test]
fn focus_without_any_target_is_refused() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(report.path(), &["focus", "--name", "empty"]).unwrap();

    assert_ne!(output.status.code(), Some(0));
    assert!(!report.path().join("focus.json").exists());
}

#[test]
fn query_search_offers_seeds_that_digua_focus_accepts() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let searched = run_digua(report.path(), &["query", "search", "order"]).unwrap();
    let candidates = parse_stdout(&searched).unwrap();
    let route_seed = candidates["entrypoints"]["candidates"][0]["seed"]
        .as_str()
        .unwrap()
        .to_owned();
    let card_seed = candidates["cards"]["candidates"][0]["seed"]
        .as_str()
        .unwrap()
        .to_owned();
    let output = run_digua(
        report.path(),
        &["focus", "--seed", &route_seed, "--show", &card_seed],
    )
    .unwrap();

    assert_eq!(searched.status.code(), Some(0));
    assert_eq!(route_seed, "PUT /orders/{id}");
    assert!(card_seed.starts_with("card:"), "{card_seed}");
    assert_eq!(output.status.code(), Some(0));
}

#[test]
fn depth_flag_limits_seed_hops_and_records_depth_in_request() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &[
            "focus",
            "--seed",
            "OrderService.Load",
            "--depth",
            "1",
            "--name",
            "shallow",
        ],
    )
    .unwrap();
    let saved = read_saved_focus(report.path());

    assert_eq!(output.status.code(), Some(0));
    assert_eq!(saved["request"]["depth"], 1);
    assert_eq!(
        saved["members"],
        json!([UPDATE_API, ORDER_SAVE, ORDER_LOAD])
    );
}
