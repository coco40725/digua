mod support;

use digua_core::graph::CodeGraph;
use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::{GraphEdgeKind, PageRoute, trace_page_routes};
use support::{build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

fn build_orders_snapshot() -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint("ts:page:/orders", "/orders", EntrypointKind::Page),
        build_typed_entrypoint(
            "ts:page:/orders/archive",
            "/orders/archive",
            EntrypointKind::Page,
        ),
        build_symbol("ts:OrdersPage", "hash"),
        build_symbol("ts:OrderTable", "hash"),
        build_symbol("ts:useOrders", "hash"),
        build_symbol("ts:Toolbar", "hash"),
        build_symbol("ts:useOrderCount", "hash"),
        build_symbol("ts:useExport", "hash"),
        build_symbol("ts:Footer", "hash"),
        build_symbol("ts:ArchivePage", "hash"),
        build_symbol("ts:ORDERS_QUERY", "hash"),
        build_symbol("ts:EXPORT_MUTATION", "hash"),
        build_symbol("ts:ARCHIVE_QUERY", "hash"),
        build_typed_entrypoint("cs:Query.orders", "Query.orders", EntrypointKind::Graphql),
        build_typed_entrypoint(
            "cs:Mutation.export",
            "Mutation.export",
            EntrypointKind::Graphql,
        ),
        build_typed_entrypoint("cs:Query.archive", "Query.archive", EntrypointKind::Graphql),
        build_typed_entrypoint(
            "cs:Order.customer",
            "Order.customer",
            EntrypointKind::Graphql,
        ),
    ];
    let edges = vec![
        build_edge("ts:page:/orders", "ts:OrdersPage", EdgeKind::Renders),
        build_edge("ts:OrdersPage", "ts:OrderTable", EdgeKind::Renders),
        build_edge("ts:OrdersPage", "ts:Toolbar", EdgeKind::Renders),
        build_edge("ts:OrdersPage", "ts:Footer", EdgeKind::Renders),
        build_edge(
            "ts:OrdersPage",
            "ts:page:/orders/archive",
            EdgeKind::Renders,
        ),
        build_edge("ts:OrderTable", "ts:useOrders", EdgeKind::Calls),
        build_edge("ts:useOrders", "ts:ORDERS_QUERY", EdgeKind::References),
        build_edge("ts:Toolbar", "ts:useOrderCount", EdgeKind::Calls),
        build_edge("ts:useOrderCount", "ts:ORDERS_QUERY", EdgeKind::References),
        build_edge("ts:Toolbar", "ts:useExport", EdgeKind::Calls),
        build_edge("ts:useExport", "ts:EXPORT_MUTATION", EdgeKind::References),
        build_edge("ts:ORDERS_QUERY", "cs:Query.orders", EdgeKind::Requests),
        build_edge("ts:ORDERS_QUERY", "cs:Order.customer", EdgeKind::Requests),
        build_edge(
            "ts:EXPORT_MUTATION",
            "cs:Mutation.export",
            EdgeKind::Requests,
        ),
        build_edge(
            "ts:page:/orders/archive",
            "ts:ArchivePage",
            EdgeKind::Renders,
        ),
        build_edge("ts:ArchivePage", "ts:ARCHIVE_QUERY", EdgeKind::References),
        build_edge("ts:ARCHIVE_QUERY", "cs:Query.archive", EdgeKind::Requests),
    ];

    build_snapshot(symbols, edges)
}

fn find_page<'routes>(
    page_routes: &'routes [PageRoute],
    route: &str,
) -> Option<&'routes PageRoute> {
    page_routes
        .iter()
        .find(|page_route| page_route.route == route)
}

fn list_frontend_nodes(page_route: &PageRoute, api_route: &str) -> Option<Vec<String>> {
    let api_path = page_route
        .api_paths
        .iter()
        .find(|api_path| api_path.route == api_route)?;
    let mut nodes: Vec<String> = api_path
        .frontend_edges
        .iter()
        .flat_map(|edge| [edge.from.clone(), edge.to.clone()])
        .collect();

    nodes.sort();
    nodes.dedup();

    Some(nodes)
}

#[test]
fn page_route_lists_one_api_path_per_request_named_after_its_root_field() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let orders = find_page(&page_routes, "/orders").unwrap();
    let api_routes: Vec<&str> = orders
        .api_paths
        .iter()
        .map(|api_path| api_path.route.as_str())
        .collect();

    assert_eq!(api_routes, ["Mutation.export", "Query.orders"]);
}

#[test]
fn api_path_frontend_part_holds_only_nodes_leading_to_its_request() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let nodes = list_frontend_nodes(
        find_page(&page_routes, "/orders").unwrap(),
        "Mutation.export",
    )
    .unwrap();

    assert_eq!(
        nodes,
        [
            "cs:Mutation.export",
            "ts:EXPORT_MUTATION",
            "ts:OrdersPage",
            "ts:Toolbar",
            "ts:page:/orders",
            "ts:useExport"
        ]
    );
}

#[test]
fn request_reached_by_two_branches_keeps_both_branches() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let nodes =
        list_frontend_nodes(find_page(&page_routes, "/orders").unwrap(), "Query.orders").unwrap();

    assert!(nodes.contains(&"ts:useOrders".to_owned()));
    assert!(nodes.contains(&"ts:useOrderCount".to_owned()));
}

#[test]
fn walk_from_a_page_stops_at_another_page_entry() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let archive_routes: Vec<&str> = find_page(&page_routes, "/orders/archive")
        .unwrap()
        .api_paths
        .iter()
        .map(|api_path| api_path.route.as_str())
        .collect();

    assert!(
        !find_page(&page_routes, "/orders")
            .unwrap()
            .api_paths
            .iter()
            .any(|api_path| api_path.route == "Query.archive")
    );
    assert_eq!(archive_routes, ["Query.archive"]);
}

#[test]
fn nested_graphql_fields_stay_on_the_api_path_of_their_query() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let orders = find_page(&page_routes, "/orders").unwrap();
    let query = orders
        .api_paths
        .iter()
        .find(|api_path| api_path.route == "Query.orders")
        .unwrap();

    assert_eq!(query.request_id, "ts:ORDERS_QUERY");
    assert_eq!(query.entry_ids, ["cs:Order.customer", "cs:Query.orders"]);
}

#[test]
fn document_constant_a_hook_reads_is_a_references_edge_on_the_api_path() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let orders = find_page(&page_routes, "/orders").unwrap();
    let api_path = orders
        .api_paths
        .iter()
        .find(|api_path| api_path.route == "Query.orders")
        .unwrap();
    let edge_kind = api_path
        .frontend_edges
        .iter()
        .find(|edge| edge.from == "ts:useOrders" && edge.to == "ts:ORDERS_QUERY")
        .map(|edge| edge.kind);

    assert_eq!(edge_kind, Some(GraphEdgeKind::References));
}
