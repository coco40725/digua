//! 功能：追出改動影響到哪裡
//! 規則：改動往上追到會執行它的入口，中間隔著介面也追得到

use digua_core::schema::{Edge, EdgeKind, EdgeResolution};
use digua_core::trace::trace_impact;

use crate::support::{
    build_edge, build_entrypoint, build_snapshot, build_symbol, replace_body_hash,
};

/// controller 呼叫的是介面，改了實作，仍然追到 `PUT /campaign`
#[test]
fn change_behind_an_interface_reaches_the_entrypoint() {
    let symbols = vec![
        build_entrypoint("Controller.Put", "PUT /campaign"),
        build_symbol("IService.Update", "interface"),
        build_symbol("Service.Update", "old"),
    ];
    let edges = vec![
        build_edge("Controller.Put", "IService.Update", EdgeKind::Calls),
        build_edge("IService.Update", "Service.Update", EdgeKind::Implements),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[2] = replace_body_hash(&head_symbols[2], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));
    let reached = &report.changes[0].entrypoints;

    assert_eq!(reached.len(), 1);
    assert_eq!(
        reached[0].path,
        ["Controller.Put", "IService.Update", "Service.Update"]
    );
}

/// 前端用物件實作介面，改了建立物件的函式，仍然追到 `/forms` 頁面
#[test]
fn change_in_an_object_literal_implementation_reaches_the_entrypoint() {
    let symbols = vec![
        build_entrypoint("Page.render", "/forms"),
        build_symbol("createPort", "old"),
    ];
    let edges = vec![
        build_edge("Page.render", "SyncPort.save", EdgeKind::Calls),
        Edge {
            resolution: EdgeResolution::Structural,
            ..build_edge("SyncPort.save", "createPort", EdgeKind::Implements)
        },
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[1] = replace_body_hash(&head_symbols[1], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));

    assert_eq!(
        report.changes[0].entrypoints[0].path,
        ["Page.render", "SyncPort.save", "createPort"]
    );
}

/// 改的就是入口本身，影響的入口就是它自己
#[test]
fn changed_entrypoint_reports_itself() {
    let base = build_snapshot(
        vec![build_entrypoint("Controller.Put", "PUT /campaign")],
        Vec::new(),
    );
    let mut head_symbol = build_entrypoint("Controller.Put", "PUT /campaign");

    head_symbol = replace_body_hash(&head_symbol, "changed");

    let report = trace_impact(&base, &build_snapshot(vec![head_symbol], Vec::new()));

    assert_eq!(report.changes[0].entrypoints[0].path, ["Controller.Put"]);
}
