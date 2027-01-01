//! 功能：追出改動影響到哪裡
//! 規則：刪掉的方法照舊版的呼叫關係，找出受影響的入口和資料表

use digua_core::compare::ChangeKind;
use digua_core::schema::{EdgeKind, Snapshot};
use digua_core::trace::trace_impact;

use crate::support::{build_db_access, build_edge, build_entrypoint, build_snapshot, build_symbol};

/// 新版刪掉清庫存的方法，連呼叫它的那一行也刪了：仍然列出原本會走到它的 `PUT /stock` 和它寫的 `shop.stock`
#[test]
fn removed_method_reports_the_entrypoint_and_table_of_the_base_version() {
    let report = trace_impact(&build_stock_base(), &build_stock_head());
    let change = &report.changes[0];
    let routes: Vec<&str> = change
        .entrypoints
        .iter()
        .map(|entrypoint| entrypoint.route.as_str())
        .collect();
    let tables: Vec<&str> = change
        .tables
        .iter()
        .map(|table| table.table.as_str())
        .collect();

    assert_eq!(change.change, ChangeKind::Removed);
    assert_eq!(routes, ["PUT /stock"]);
    assert_eq!(tables, ["shop.stock"]);
}

fn build_stock_base() -> Snapshot {
    let symbols = vec![
        build_entrypoint("Controller.Put", "PUT /stock"),
        build_symbol("Service.Clear", "same"),
    ];
    let edges = vec![build_edge(
        "Controller.Put",
        "Service.Clear",
        EdgeKind::Calls,
    )];
    let mut base = build_snapshot(symbols, edges);

    base.db_access = vec![build_db_access("Service.Clear", "DELETE FROM shop.stock")];

    base
}

fn build_stock_head() -> Snapshot {
    build_snapshot(
        vec![build_entrypoint("Controller.Put", "PUT /stock")],
        Vec::new(),
    )
}
