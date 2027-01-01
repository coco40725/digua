//! 功能：用指令查報告
//! 規則：查一個方法的影響範圍，列出往上影響到哪些頁面、API、排程，往下碰到哪些資料表

use crate::fixtures::query::run_query;
use crate::fixtures::sample_report::{ORDER_LOAD, parse_stdout, write_report};

/// 下指令查 `OrderService.Load`，回傳的 JSON 有 `PUT /orders/{id}` 和 orders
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
