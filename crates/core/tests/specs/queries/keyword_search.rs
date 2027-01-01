//! 功能：用指令查報告
//! 規則：用關鍵字找，方法、入口、資料表、類別分開列；每類最多列 20 個，另外寫總數

use digua_core::query::{SeedCandidate, list_seed_candidates};

use crate::fixtures::feature_seeds::{SERVICE_SAVE, build_reporting_snapshot, build_view};
use crate::support::{build_snapshot, build_symbol};

/// 找 REPORT，找到方法、`/reports` 和 `Query.reports` 兩個入口、`report_rows` 資料表，還有 `ReportService` 類別
#[test]
fn keyword_finds_symbols_routes_tables_and_cards() {
    let view = build_view(&build_reporting_snapshot());
    let found = list_seed_candidates(&view, "REPORT");

    assert!(list_seeds(&found.symbols.candidates).contains(&SERVICE_SAVE));
    assert_eq!(
        list_seeds(&found.entrypoints.candidates),
        ["/reports", "Query.reports"]
    );
    assert_eq!(list_seeds(&found.tables.candidates), ["table:report_rows"]);
    assert!(list_seeds(&found.cards.candidates).contains(&"card:cs:Shop.ReportService"));
    assert_eq!(found.tables.total, 1);
}

/// 有 25 個方法符合，列出 20 個，總數寫 25
#[test]
fn more_matches_than_the_limit_keep_the_total() {
    let symbols = (0..25)
        .map(|index| build_symbol(&format!("cs:Api:M:Shop.Report{index}.Run"), "same"))
        .collect();
    let view = build_view(&build_snapshot(symbols, Vec::new()));
    let found = list_seed_candidates(&view, "report");

    assert_eq!(
        (found.symbols.total, found.symbols.candidates.len()),
        (25, 20)
    );
}

fn list_seeds(candidates: &[SeedCandidate]) -> Vec<&str> {
    candidates
        .iter()
        .map(|candidate| candidate.seed.as_str())
        .collect()
}
