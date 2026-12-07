mod support;

use digua_core::impact::{GraphEdgeKind, ImpactReport, NodeLayer, trace_impact};
use digua_core::schema::{EdgeKind, EntrypointKind, Symbol};
use support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
    replace_body_hash,
};

fn build_frontend_symbol(id: &str) -> Symbol {
    build_symbol(id, "same")
}

fn trace_service_change() -> ImpactReport {
    let symbols = vec![
        build_typed_entrypoint(
            "ts:web/App.tsx:route:/orders",
            "/orders",
            EntrypointKind::Page,
        ),
        build_frontend_symbol("ts:web/OrdersPage.tsx:OrdersPage"),
        build_typed_entrypoint(
            "cs:Api:Orders.Put",
            "PUT /orders/{id}",
            EntrypointKind::Http,
        ),
        build_symbol("cs:Api:OrderService.Update", "old"),
        build_symbol("cs:Api:OrderRepository.Save", "same"),
        build_symbol("cs:Api:AuditLog.Write", "same"),
    ];
    let edges = vec![
        build_edge(
            "ts:web/App.tsx:route:/orders",
            "ts:web/OrdersPage.tsx:OrdersPage",
            EdgeKind::Renders,
        ),
        build_edge(
            "ts:web/OrdersPage.tsx:OrdersPage",
            "cs:Api:Orders.Put",
            EdgeKind::Requests,
        ),
        build_edge(
            "cs:Api:Orders.Put",
            "cs:Api:OrderService.Update",
            EdgeKind::Calls,
        ),
        build_edge(
            "cs:Api:OrderService.Update",
            "cs:Api:OrderRepository.Save",
            EdgeKind::Calls,
        ),
        build_edge(
            "cs:Api:OrderService.Update",
            "cs:Api:AuditLog.Write",
            EdgeKind::Calls,
        ),
    ];
    let mut base = build_snapshot(symbols, edges);

    base.db_access = vec![build_db_access(
        "cs:Api:OrderRepository.Save",
        "UPDATE orders SET total = @Total",
    )];

    let mut head = base.clone();

    head.symbols[3] = replace_body_hash(&head.symbols[3], "new");

    trace_impact(&base, &head)
}

fn find_layer(report: &ImpactReport, id: &str) -> Option<NodeLayer> {
    report
        .graph
        .nodes
        .iter()
        .find(|node| node.id == id)
        .map(|node| node.layer)
}

#[test]
fn graph_spans_from_the_page_to_the_written_table() {
    let report = trace_service_change();
    let layers: Vec<Option<NodeLayer>> = [
        "ts:web/App.tsx:route:/orders",
        "ts:web/OrdersPage.tsx:OrdersPage",
        "cs:Api:Orders.Put",
        "cs:Api:OrderService.Update",
        "table:orders",
    ]
    .iter()
    .map(|id| find_layer(&report, id))
    .collect();

    assert_eq!(
        layers,
        [
            Some(NodeLayer::Page),
            Some(NodeLayer::Frontend),
            Some(NodeLayer::BackendEntry),
            Some(NodeLayer::Backend),
            Some(NodeLayer::Table),
        ]
    );
}

#[test]
fn callee_that_reaches_no_table_is_left_out() {
    let report = trace_service_change();

    assert_eq!(find_layer(&report, "cs:Api:AuditLog.Write"), None);
    assert_eq!(
        find_layer(&report, "cs:Api:OrderRepository.Save"),
        Some(NodeLayer::Backend)
    );
}

#[test]
fn table_access_is_a_writes_edge_from_the_symbol_sending_the_sql() {
    let report = trace_service_change();
    let table_edges: Vec<(&str, GraphEdgeKind)> = report
        .graph
        .edges
        .iter()
        .filter(|edge| edge.to == "table:orders")
        .map(|edge| (edge.from.as_str(), edge.kind))
        .collect();

    assert_eq!(
        table_edges,
        [("cs:Api:OrderRepository.Save", GraphEdgeKind::Writes)]
    );
}

#[test]
fn changed_node_is_marked_and_listed_by_its_change() {
    let report = trace_service_change();
    let changed: Vec<&str> = report
        .graph
        .nodes
        .iter()
        .filter(|node| node.change.is_some())
        .map(|node| node.id.as_str())
        .collect();

    assert_eq!(changed, ["cs:Api:OrderService.Update"]);
    assert!(
        report.changes[0]
            .nodes
            .contains(&"ts:web/App.tsx:route:/orders".to_owned())
    );
}

#[test]
fn request_edge_from_the_frontend_is_kept_in_the_graph() {
    let report = trace_service_change();

    assert!(
        report
            .graph
            .edges
            .iter()
            .any(|edge| edge.from == "ts:web/OrdersPage.tsx:OrdersPage"
                && edge.to == "cs:Api:Orders.Put"
                && edge.kind == GraphEdgeKind::Requests)
    );
}
