use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::trace_impact;
use digua_core::view::review::{ReviewUnit, ReviewUnitKind};
use digua_core::view::{ReportExtensions, ViewData, build_view_data};

use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
};

pub const PAGE_ROUTE: &str = "ts:web/src/App.tsx:route:/orders";

pub const ORDERS_PAGE: &str = "ts:web/src/OrdersPage.tsx:OrdersPage";

pub const ORDER_TABLE: &str = "ts:web/src/OrderTable.tsx:OrderTable";

pub const ORDERS_QUERY: &str = "ts:web/src/api.ts:ORDERS_QUERY";

pub const RESOLVER: &str = "cs:Api:M:Shop.OrderResolver.Orders";

pub const SERVICE: &str = "cs:Api:M:Shop.OrderService.Load(System.Int32)";

pub const REPOSITORY: &str = "cs:Api:M:Shop.OrderRepository.Load";

pub fn build_shop(service_hash: &str) -> Snapshot {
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

pub fn build_shop_view() -> ViewData {
    let base = build_shop("before");
    let head = build_shop("after");
    let report = trace_impact(&base, &head);

    build_view_data(&report, (&base, &head), ReportExtensions::default())
}

pub fn find_page_unit(view: &ViewData) -> Option<&ReviewUnit> {
    view.review
        .units
        .iter()
        .find(|unit| unit.kind == ReviewUnitKind::Page)
}
