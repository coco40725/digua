//! 功能：用指令查報告
//! 規則：查詢只回答新版有的方法，這次刪掉的查不到

use digua_core::query::{build_view_graph_index, find_symbols};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::feature_seeds::{SERVICE_LOAD, SERVICE_SAVE, build_reporting_snapshot};

/// 新版刪掉 `ReportService` 的 Save：查它對不到，查 Load 還在
#[test]
fn removed_method_is_not_found() {
    let base = build_reporting_snapshot();
    let mut head = base.clone();

    head.symbols.retain(|symbol| symbol.id != SERVICE_SAVE);

    let report = trace_impact(&base, &head);
    let view = build_view_data(&report, (&base, &head), ReportExtensions::default());
    let graph = build_view_graph_index(&view);

    assert!(view.nodes.iter().any(|node| node.id == SERVICE_SAVE));
    assert_eq!(find_symbols(&graph, SERVICE_SAVE), []);
    assert_eq!(find_symbols(&graph, SERVICE_LOAD).len(), 1);
}
