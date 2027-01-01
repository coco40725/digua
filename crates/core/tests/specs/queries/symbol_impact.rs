//! 功能：用指令查報告
//! 規則：查一個方法的影響範圍，列出往上影響到哪些頁面、API、排程，往下碰到哪些資料表

use digua_core::graph::CodeGraph;
use digua_core::query::build_view_graph_index;
use digua_core::schema::{Dispatch, EdgeKind, EntrypointKind};
use digua_core::trace::sql::SqlOperation;
use digua_core::trace::{trace_impact, trace_symbol_reach};
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::query::{ORDER_LOAD, build_shop};
use crate::support::{build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

/// 查 `OrderService.Load`，往上有 `PUT /orders/{id}` 和 `/orders/:id/edit`，往下會更新 orders
#[test]
fn reach_lists_the_page_and_api_above_and_the_table_below() {
    let graph = CodeGraph::new(&build_shop());
    let reach = trace_symbol_reach(ORDER_LOAD, &graph);
    let routes: Vec<&str> = reach
        .entrypoints
        .iter()
        .map(|entrypoint| entrypoint.route.as_str())
        .collect();
    let tables: Vec<(&str, &[SqlOperation])> = reach
        .tables
        .iter()
        .map(|table| (table.table.as_str(), table.operations.as_slice()))
        .collect();

    assert_eq!(routes, ["PUT /orders/{id}", "/orders/:id/edit"]);
    assert_eq!(tables, [("orders", [SqlOperation::Update].as_slice())]);
}

/// 儲存和更正共用一個介面，查儲存的處理方法，只列出儲存那支 API
#[test]
fn impact_through_a_dispatched_interface_reaches_only_the_caller_that_runs_it() {
    let interface_execute = "cs:Api:M:Shop.IHandler`2.Execute(`0)";
    let save_handler = "cs:Api:M:Shop.SaveHandler.Execute(Shop.SaveCommand)";
    let correct_handler = "cs:Api:M:Shop.CorrectHandler.Execute(Shop.CorrectCommand)";
    let save_mutation = "cs:Api:M:Shop.Mutation.Save";
    let correct_mutation = "cs:Api:M:Shop.Mutation.Correct";
    let symbols = vec![
        build_typed_entrypoint(save_mutation, "Mutation.save", EntrypointKind::Graphql),
        build_typed_entrypoint(
            correct_mutation,
            "Mutation.correct",
            EntrypointKind::Graphql,
        ),
        build_symbol(interface_execute, "contract"),
        build_symbol(save_handler, "save"),
        build_symbol(correct_handler, "correct"),
    ];
    let edges = vec![
        build_edge(save_mutation, interface_execute, EdgeKind::Calls),
        build_edge(correct_mutation, interface_execute, EdgeKind::Calls),
        build_edge(interface_execute, save_handler, EdgeKind::Implements),
        build_edge(interface_execute, correct_handler, EdgeKind::Implements),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.dispatches = vec![
        build_dispatch(save_mutation, interface_execute, save_handler),
        build_dispatch(correct_mutation, interface_execute, correct_handler),
    ];

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let reach = trace_symbol_reach(save_handler, &build_view_graph_index(&view));
    let reached = serde_json::to_value(&reach.entrypoints).unwrap();

    assert_eq!(reached.as_array().map(Vec::len), Some(1), "{reached}");
    assert!(reached.to_string().contains(save_mutation));
}

fn build_dispatch(from: &str, via: &str, to: &str) -> Dispatch {
    Dispatch {
        from: from.to_owned(),
        via: via.to_owned(),
        to: to.to_owned(),
        evidence: None,
        registration: None,
    }
}
