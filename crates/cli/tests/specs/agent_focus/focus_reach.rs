//! 功能：agent 聚焦
//! 規則：從起點往下帶出資料表、往上帶出頁面、API 和排程，不相干的不帶

use serde_json::json;

use crate::fixtures::focus::read_saved_focus;
use crate::fixtures::sample_report::{
    ORDER_LOAD, ORDER_SAVE, UPDATE_API, parse_stdout, run_digua, write_report,
};

/// 下指令聚焦 `OrderService.Load`，存下 API、服務、寫入的方法和 orders 共 4 項，並選取起點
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
