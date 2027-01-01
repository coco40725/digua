//! 功能：MR 審核的路徑
//! 規則：後端部分只畫走得到資料表、外部服務或改動的呼叫

use digua_core::schema::{ExternalCall, ExternalCallKind};
use digua_core::trace::{ImpactReport, trace_impact};

use crate::fixtures::touched_paths::{build_shop_snapshot, replace_bodies, trace_changes};

/// 取得現在時間的呼叫不碰表、也沒改到，不畫
#[test]
fn backend_tree_in_the_report_drops_calls_that_reach_no_table_and_no_change() {
    let report = trace_changes(&["cs:OrderService.Load"]);

    assert!(!list_tree_targets(&report).contains(&"cs:Clock.Now"));
}

/// 改的就是取得時間的方法，留在路徑上，兩個頁面的路徑都列出來
#[test]
fn changed_method_that_reaches_no_table_stays_on_the_backend_tree() {
    let report = trace_changes(&["cs:Clock.Now"]);

    assert_eq!(report.touched_paths.len(), 2);
    assert!(list_tree_targets(&report).contains(&"cs:Clock.Now"));
}

/// 那個方法會打 Elasticsearch，留在路徑上
#[test]
fn backend_tree_in_the_report_keeps_calls_that_reach_an_external_service() {
    let mut base = build_shop_snapshot(false);

    base.external_calls = vec![ExternalCall {
        from: "cs:Clock.Now".to_owned(),
        service: "Elasticsearch".to_owned(),
        kind: ExternalCallKind::Search,
        target: "SearchAsync orders".to_owned(),
        heuristic: false,
        location: None,
    }];

    let report = trace_impact(&base, &replace_bodies(&base, &["cs:OrderService.Load"]));

    assert!(list_tree_targets(&report).contains(&"cs:Clock.Now"));
}

fn list_tree_targets(report: &ImpactReport) -> Vec<&str> {
    report
        .backend_trees
        .iter()
        .flat_map(|tree| &tree.edges)
        .map(|edge| edge.to.as_str())
        .collect()
}
