//! 功能：MR 審核的路徑
//! 規則：透過介面呼叫、又知道實際跑哪個實作時，路徑只走那個實作

use digua_core::schema::{Dispatch, EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::{ImpactReport, trace_impact};
use digua_core::view::{ReportExtensions, ViewData, ViewEdgeKind, build_view_data};

use crate::fixtures::touched_paths::replace_bodies;
use crate::support::{build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const ADD_API: &str = "cs:Shop.Api:M:Shop.Api.Mutation.AddRow";
const DELETE_API: &str = "cs:Shop.Api:M:Shop.Api.Mutation.DeleteRow";
const CONTRACT: &str = "cs:Shop.Api:M:Shop.Api.IHandler.Execute";
const ADD_HANDLER: &str = "cs:Shop.Api:M:Shop.Api.AddHandler.Execute";
const DELETE_HANDLER: &str = "cs:Shop.Api:M:Shop.Api.DeleteHandler.Execute";

/// 新增和刪除走同一個介面，只改刪除的處理器：列出刪除的 API，不列新增的
#[test]
fn changed_handler_lists_only_the_api_that_runs_it() {
    let snapshot = build_handlers();

    assert_eq!(
        list_touched_entries(&trace_changed(&snapshot, DELETE_HANDLER)),
        [DELETE_API]
    );
}

/// 改的是介面本身：新增和刪除的 API 都列出來
#[test]
fn changed_interface_lists_every_api_that_calls_it() {
    let snapshot = build_handlers();

    assert_eq!(
        list_touched_entries(&trace_changed(&snapshot, CONTRACT)),
        [ADD_API, DELETE_API]
    );
}

/// 不知道實際跑哪個實作時，改刪除的處理器，兩支 API 都列出來
#[test]
fn unknown_target_keeps_every_api_behind_the_interface() {
    let snapshot = Snapshot {
        dispatches: Vec::new(),
        ..build_handlers()
    };

    assert_eq!(
        list_touched_entries(&trace_changed(&snapshot, DELETE_HANDLER)),
        [ADD_API, DELETE_API]
    );
}

/// 路徑上從刪除的 API 直接接到刪除的處理器，標成實際執行，而且算這一版的連線
#[test]
fn path_draws_the_running_line_as_part_of_the_head_version() {
    let snapshot = build_handlers();
    let report = trace_changed(&snapshot, DELETE_HANDLER);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let path_edges: Vec<(&str, &str, ViewEdgeKind, bool)> = list_path_edges(&view);

    assert_eq!(
        path_edges,
        [(DELETE_API, DELETE_HANDLER, ViewEdgeKind::Runs, false)]
    );
}

fn list_path_edges(view: &ViewData) -> Vec<(&str, &str, ViewEdgeKind, bool)> {
    let path_ids: Vec<&String> = view
        .review
        .units
        .iter()
        .flat_map(|unit| &unit.paths)
        .flat_map(|path| &path.edges)
        .collect();

    view.edges
        .iter()
        .filter(|edge| path_ids.contains(&&edge.id))
        .map(|edge| {
            (
                edge.from.as_str(),
                edge.to.as_str(),
                edge.kind,
                edge.from_base,
            )
        })
        .collect()
}

fn trace_changed(snapshot: &Snapshot, changed_id: &str) -> ImpactReport {
    trace_impact(snapshot, &replace_bodies(snapshot, &[changed_id]))
}

fn list_touched_entries(report: &ImpactReport) -> Vec<&str> {
    report
        .touched_paths
        .iter()
        .flat_map(|path| &path.entry_ids)
        .map(String::as_str)
        .collect()
}

fn build_handlers() -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint(ADD_API, "Mutation.addRow", EntrypointKind::Graphql),
        build_typed_entrypoint(DELETE_API, "Mutation.deleteRow", EntrypointKind::Graphql),
        build_symbol(CONTRACT, "same"),
        build_symbol(ADD_HANDLER, "same"),
        build_symbol(DELETE_HANDLER, "same"),
    ];
    let edges = vec![
        build_edge(ADD_API, CONTRACT, EdgeKind::Calls),
        build_edge(DELETE_API, CONTRACT, EdgeKind::Calls),
        build_edge(CONTRACT, ADD_HANDLER, EdgeKind::Implements),
        build_edge(CONTRACT, DELETE_HANDLER, EdgeKind::Implements),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.dispatches = [(ADD_API, ADD_HANDLER), (DELETE_API, DELETE_HANDLER)]
        .map(|(from, to)| Dispatch {
            from: from.to_owned(),
            via: CONTRACT.to_owned(),
            to: to.to_owned(),
            evidence: None,
            registration: None,
        })
        .into();

    snapshot
}
