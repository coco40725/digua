mod support;

use std::collections::BTreeSet;

use digua_core::graph::CodeGraph;
use digua_core::query::{
    build_view_graph_index, describe_symbol, find_route, find_symbols, list_table_users,
};
use serde_json::{Value, json};

use digua_core::schema::{Dispatch, EdgeKind, EntrypointKind, Snapshot, SymbolDoc};
use digua_core::trace::{trace_impact, trace_symbol_reach};
use digua_core::view::{
    ReportExtensions, ReportInputs, ViewData, build_view_data, compose_report_extensions,
};
use support::{build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const PAGE_ROUTE: &str = "ts:web/src/App.tsx:route:/orders";
const ORDERS_PAGE: &str = "ts:web/src/OrdersPage.tsx:OrdersPage";
const ORDER_TABLE: &str = "ts:web/src/OrderTable.tsx:OrderTable";
const ORDERS_QUERY: &str = "ts:web/src/api.ts:ORDERS_QUERY";
const RESOLVER: &str = "cs:Api:M:Shop.OrderResolver.Orders";
const SERVICE: &str = "cs:Api:M:Shop.OrderService.Load(System.Int32)";
const REPOSITORY: &str = "cs:Api:M:Shop.OrderRepository.Load";

fn build_shop(service_hash: &str) -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint(PAGE_ROUTE, "/orders", EntrypointKind::Page),
        build_symbol(ORDERS_PAGE, "page"),
        build_symbol(ORDER_TABLE, "table"),
        build_symbol(ORDERS_QUERY, "query"),
        build_typed_entrypoint(RESOLVER, "Query.orders", EntrypointKind::Graphql),
        build_symbol(SERVICE, service_hash),
        build_symbol(REPOSITORY, "repository"),
    ];
    let edges = vec![
        build_edge(PAGE_ROUTE, ORDERS_PAGE, EdgeKind::Renders),
        build_edge(ORDERS_PAGE, ORDER_TABLE, EdgeKind::Renders),
        build_edge(ORDER_TABLE, ORDERS_QUERY, EdgeKind::Calls),
        build_edge(ORDERS_QUERY, RESOLVER, EdgeKind::Requests),
        build_edge(RESOLVER, SERVICE, EdgeKind::Calls),
        build_edge(SERVICE, REPOSITORY, EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.db_access = vec![build_db_access(REPOSITORY, "SELECT id FROM orders")];

    snapshot
}

fn build_shop_view() -> ViewData {
    let base = build_shop("before");
    let head = build_shop("after");
    let report = trace_impact(&base, &head);

    build_view_data(&report, (&base, &head), ReportExtensions::default())
}

fn answer_every_question(graph: &CodeGraph) -> Value {
    let matches = find_symbols(graph, "Load");
    let reach = trace_symbol_reach(SERVICE, graph);

    json!({
        "matches": matches,
        "symbol": describe_symbol(graph, SERVICE),
        "impact": { "entrypoints": reach.entrypoints, "tables": reach.tables },
        "table": list_table_users(graph, "orders"),
        "page": find_route(graph, "/orders"),
        "api": find_route(graph, "Query.orders"),
    })
}

fn collect_symbol_ids(answer: &Value, symbol_ids: &mut BTreeSet<String>) {
    match answer {
        Value::String(text) if text.starts_with("cs:") || text.starts_with("ts:") => {
            symbol_ids.insert(text.clone());
        }
        Value::Array(items) => items
            .iter()
            .for_each(|item| collect_symbol_ids(item, symbol_ids)),
        Value::Object(fields) => fields
            .values()
            .for_each(|field| collect_symbol_ids(field, symbol_ids)),
        _ => {}
    }
}

#[test]
fn every_symbol_a_query_answers_with_is_a_view_data_node() {
    let view = build_shop_view();
    let answer = answer_every_question(&build_view_graph_index(&view));
    let node_ids: BTreeSet<String> = view.nodes.iter().map(|node| node.id.clone()).collect();
    let mut answered_ids = BTreeSet::new();

    collect_symbol_ids(&answer, &mut answered_ids);

    assert!(answered_ids.contains(REPOSITORY));
    assert!(answered_ids.is_subset(&node_ids), "{answered_ids:?}");
}

#[test]
fn queries_on_view_data_answer_like_queries_on_the_head_snapshot() {
    let head = build_shop("after");
    let view = build_shop_view();

    assert_eq!(
        answer_every_question(&build_view_graph_index(&view)),
        answer_every_question(&CodeGraph::new(&head))
    );
}

#[test]
fn symbol_query_returns_the_doc_of_a_symbol_off_every_impact_path() {
    let unused = "cs:Api:M:Shop.Unused.Run";
    let mut base = build_shop("before");
    let mut head = build_shop("after");
    let mut documented = build_symbol(unused, "same");

    documented.doc = Some(SymbolDoc {
        summary: Some("runs nothing".to_owned()),
        signature: None,
        params: Vec::new(),
        returns: None,
    });
    base.symbols.push(documented.clone());
    head.symbols.push(documented);

    let report = trace_impact(&base, &head);
    let inputs = ReportInputs {
        traced_symbols: report.traced_symbols(),
        ..ReportInputs::default()
    };
    let extensions = compose_report_extensions(&base, &head, inputs);
    let view = build_view_data(&report, (&base, &head), extensions);
    let description = describe_symbol(&build_view_graph_index(&view), unused).unwrap();

    assert!(!report.traced_symbols().contains(unused));
    assert_eq!(
        description.doc.and_then(|doc| doc.summary).as_deref(),
        Some("runs nothing")
    );
}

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
