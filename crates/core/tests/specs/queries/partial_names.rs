//! 功能：用指令查報告
//! 規則：方法名稱不用寫完整，也不分大小寫；全名對得上就只回那一個

use digua_core::graph::CodeGraph;
use digua_core::query::find_symbols;

use crate::fixtures::query::{INVOICE_LOAD, ORDER_LOAD, build_shop};

/// 給完整的識別碼，只回那一個方法
#[test]
fn exact_id_returns_only_that_symbol() {
    assert_eq!(list_match_ids(ORDER_LOAD), [ORDER_LOAD]);
}

/// 只寫 Load，`InvoiceService` 和 `OrderService` 的 Load 都列出來
#[test]
fn method_name_matches_every_class_that_has_it() {
    assert_eq!(list_match_ids("Load"), [INVOICE_LOAD, ORDER_LOAD]);
}

/// 寫 `orderservice.load`，只回 `OrderService.Load`，不會帶出 `LoadAll`
#[test]
fn full_name_ignores_case_and_wins_over_partial_matches() {
    assert_eq!(list_match_ids("orderservice.load"), [ORDER_LOAD]);
}

/// 找不到 Shipment，回空的結果
#[test]
fn nothing_matches_returns_empty() {
    assert_eq!(list_match_ids("Shipment"), Vec::<String>::new());
}

fn list_match_ids(needle: &str) -> Vec<String> {
    let graph = CodeGraph::new(&build_shop());

    find_symbols(&graph, needle)
        .into_iter()
        .map(|found| found.id)
        .collect()
}
