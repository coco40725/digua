use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::BackendTree;

use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
};

pub fn build_orders_backend() -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint("cs:Query.orders", "Query.orders", EntrypointKind::Graphql),
        build_symbol("cs:IOrderService.Load", "hash"),
        build_symbol("cs:OrderService.Load", "hash"),
        build_symbol("cs:OrderRepository.Load", "hash"),
        build_symbol("cs:AuditLog.Write", "hash"),
    ];
    let edges = vec![
        build_edge("cs:Query.orders", "cs:IOrderService.Load", EdgeKind::Calls),
        build_edge(
            "cs:IOrderService.Load",
            "cs:OrderService.Load",
            EdgeKind::Implements,
        ),
        build_edge(
            "cs:OrderService.Load",
            "cs:OrderRepository.Load",
            EdgeKind::Calls,
        ),
        build_edge("cs:OrderService.Load", "cs:AuditLog.Write", EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.db_access = vec![
        build_db_access("cs:OrderRepository.Load", "SELECT * FROM orders"),
        build_db_access("cs:AuditLog.Write", "INSERT INTO audit_log (id) VALUES (1)"),
    ];

    snapshot
}

pub fn find_tree<'trees>(
    trees: &'trees [BackendTree],
    entry_id: &str,
) -> Option<&'trees BackendTree> {
    trees.iter().find(|tree| tree.entry_id == entry_id)
}

pub const ORDERS_DB_SET: &str = "cs:Shop:P:Shop.Data.ShopDbContext.Orders";
