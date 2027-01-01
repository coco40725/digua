use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::PageRoute;

use crate::support::{build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

pub fn build_orders_snapshot() -> Snapshot {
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

pub fn find_page<'routes>(
    page_routes: &'routes [PageRoute],
    route: &str,
) -> Option<&'routes PageRoute> {
    page_routes
        .iter()
        .find(|page_route| page_route.route == route)
}
