use digua_core::schema::{EdgeKind, EntrypointKind, Symbol};
use digua_core::trace::{ImpactReport, NodeLayer, trace_impact};

use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
    replace_body_hash,
};

pub fn build_frontend_symbol(id: &str) -> Symbol {
    build_symbol(id, "same")
}

pub fn trace_service_change() -> ImpactReport {
    trace_service_change_through(None)
}

pub fn trace_service_change_through(db_set_id: Option<&str>) -> ImpactReport {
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

pub fn find_layer(report: &ImpactReport, id: &str) -> Option<NodeLayer> {
    report
        .graph
        .nodes
        .iter()
        .find(|node| node.id == id)
        .map(|node| node.layer)
}

pub const ORDERS_DB_SET: &str = "cs:Api:P:Api.Data.ShopDbContext.Orders";
