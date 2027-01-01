//! 功能：追出改動影響到哪裡
//! 規則：沒有呼叫到改動的入口不列

use digua_core::schema::EdgeKind;
use digua_core::trace::trace_impact;

use crate::support::{
    build_edge, build_entrypoint, build_snapshot, build_symbol, replace_body_hash,
};

/// `PUT /campaign` 用到改動、`GET /campaign` 沒用到，只列 `PUT`
#[test]
fn entrypoint_not_calling_the_change_is_not_reported() {
    let symbols = vec![
        build_entrypoint("Controller.Put", "PUT /campaign"),
        build_entrypoint("Controller.Get", "GET /campaign"),
        build_symbol("Service.Update", "old"),
    ];
    let edges = vec![build_edge(
        "Controller.Put",
        "Service.Update",
        EdgeKind::Calls,
    )];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[2] = replace_body_hash(&head_symbols[2], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));
    let routes: Vec<&str> = report.changes[0]
        .entrypoints
        .iter()
        .map(|entrypoint| entrypoint.route.as_str())
        .collect();

    assert_eq!(routes, ["PUT /campaign"]);
}
