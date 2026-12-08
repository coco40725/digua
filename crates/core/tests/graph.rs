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
    trace_service_change_through(None)
}

fn trace_service_change_through(db_set_id: Option<&str>) -> ImpactReport {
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
    base.db_access[0].via = db_set_id.map(str::to_owned);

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

#[test]
fn edges_only_join_nodes_that_are_in_the_graph() {
    let mut report_input_symbols = vec![
        build_typed_entrypoint("cs:Api:Orders.Get", "GET /orders", EntrypointKind::Http),
        build_symbol("cs:Api:OrderLoader.LoadBatch", "old"),
    ];
    let edges = vec![
        build_edge(
            "cs:Api:Orders.Get",
            "cs:Library:BatchLoader.Load",
            EdgeKind::Calls,
        ),
        build_edge(
            "cs:Library:BatchLoader.Load",
            "cs:Api:OrderLoader.LoadBatch",
            EdgeKind::Overrides,
        ),
    ];
    let base = build_snapshot(report_input_symbols.clone(), edges.clone());

    report_input_symbols[1] = replace_body_hash(&report_input_symbols[1], "new");

    let report = trace_impact(&base, &build_snapshot(report_input_symbols, edges));
    let node_ids: Vec<&str> = report
        .graph
        .nodes
        .iter()
        .map(|node| node.id.as_str())
        .collect();
    let dangling_edges = report
        .graph
        .edges
        .iter()
        .filter(|edge| {
            !node_ids.contains(&edge.from.as_str()) || !node_ids.contains(&edge.to.as_str())
        })
        .count();

    assert_eq!(dangling_edges, 0);
}

const ORDERS_DB_SET: &str = "cs:Api:P:Api.Data.ShopDbContext.Orders";

#[test]
fn ef_core_write_goes_through_a_db_set_node_named_after_its_context() {
    let report = trace_service_change_through(Some(ORDERS_DB_SET));
    let db_set = report
        .graph
        .nodes
        .iter()
        .find(|node| node.id == ORDERS_DB_SET)
        .unwrap();
    let edges: Vec<(&str, &str, GraphEdgeKind)> = report
        .graph
        .edges
        .iter()
        .filter(|edge| edge.from == ORDERS_DB_SET || edge.to == ORDERS_DB_SET)
        .map(|edge| (edge.from.as_str(), edge.to.as_str(), edge.kind))
        .collect();

    assert_eq!(db_set.name, "ShopDbContext.Orders");
    assert_eq!(db_set.layer, NodeLayer::Backend);
    assert_eq!(
        edges,
        [
            (
                "cs:Api:OrderRepository.Save",
                ORDERS_DB_SET,
                GraphEdgeKind::Writes
            ),
            (ORDERS_DB_SET, "table:orders", GraphEdgeKind::Maps),
        ]
    );
}
