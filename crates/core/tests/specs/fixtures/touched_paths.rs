use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot, Symbol};
use digua_core::trace::{ImpactReport, TouchedPath, TouchedPathKind, trace_impact};

use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
    replace_body_hash,
};

pub fn build_shop_snapshot(with_legacy_hook: bool) -> Snapshot {
    let mut symbols = vec![
        build_typed_entrypoint("ts:page:/orders", "/orders", EntrypointKind::Page),
        build_typed_entrypoint("ts:page:/dashboard", "/dashboard", EntrypointKind::Page),
        build_symbol("ts:OrdersPage", "hash"),
        build_symbol("ts:DashboardPage", "hash"),
        build_symbol("ts:OrderTable", "hash"),
        build_symbol("ts:useOrders", "hash"),
        build_symbol("ts:Toolbar", "hash"),
        build_symbol("ts:Footer", "hash"),
        build_symbol("ts:FooterLink", "hash"),
        build_symbol("ts:ORDERS_QUERY", "hash"),
        build_symbol("ts:EXPORT_MUTATION", "hash"),
        build_typed_entrypoint("cs:Query.orders", "Query.orders", EntrypointKind::Graphql),
        build_typed_entrypoint(
            "cs:Mutation.export",
            "Mutation.export",
            EntrypointKind::Graphql,
        ),
        build_symbol("cs:OrderService.Load", "hash"),
        build_symbol("cs:OrderRepository.Load", "hash"),
        build_symbol("cs:OrderMapper.Map", "hash"),
        build_symbol("cs:Clock.Now", "hash"),
        build_typed_entrypoint("cs:Job.Cleanup", "Cleanup", EntrypointKind::Job),
        build_symbol("cs:Cleanup.Run", "hash"),
    ];
    let mut edges = vec![
        build_edge("ts:page:/orders", "ts:OrdersPage", EdgeKind::Renders),
        build_edge("ts:page:/dashboard", "ts:DashboardPage", EdgeKind::Renders),
        build_edge("ts:OrdersPage", "ts:OrderTable", EdgeKind::Renders),
        build_edge("ts:OrdersPage", "ts:Toolbar", EdgeKind::Renders),
        build_edge("ts:OrdersPage", "ts:Footer", EdgeKind::Renders),
        build_edge("ts:Footer", "ts:FooterLink", EdgeKind::Renders),
        build_edge("ts:OrderTable", "ts:useOrders", EdgeKind::Calls),
        build_edge("ts:useOrders", "ts:ORDERS_QUERY", EdgeKind::Calls),
        build_edge("ts:DashboardPage", "ts:ORDERS_QUERY", EdgeKind::Calls),
        build_edge("ts:Toolbar", "ts:EXPORT_MUTATION", EdgeKind::Calls),
        build_edge("ts:ORDERS_QUERY", "cs:Query.orders", EdgeKind::Requests),
        build_edge(
            "ts:EXPORT_MUTATION",
            "cs:Mutation.export",
            EdgeKind::Requests,
        ),
        build_edge("cs:Query.orders", "cs:OrderService.Load", EdgeKind::Calls),
        build_edge("cs:Query.orders", "cs:OrderMapper.Map", EdgeKind::Calls),
        build_edge("cs:OrderService.Load", "cs:Clock.Now", EdgeKind::Calls),
        build_edge(
            "cs:OrderService.Load",
            "cs:OrderRepository.Load",
            EdgeKind::Calls,
        ),
        build_edge("cs:Job.Cleanup", "cs:Cleanup.Run", EdgeKind::Calls),
    ];

    if with_legacy_hook {
        symbols.push(build_symbol("ts:useLegacy", "hash"));
        edges.push(build_edge("ts:OrderTable", "ts:useLegacy", EdgeKind::Calls));
        edges.push(build_edge(
            "ts:useLegacy",
            "ts:ORDERS_QUERY",
            EdgeKind::Calls,
        ));
    }

    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.db_access = vec![
        build_db_access("cs:OrderRepository.Load", "SELECT * FROM orders"),
        build_db_access("cs:OrderMapper.Map", "SELECT * FROM customers"),
    ];

    snapshot
}

pub fn replace_bodies(snapshot: &Snapshot, changed_ids: &[&str]) -> Snapshot {
    let symbols: Vec<Symbol> = snapshot
        .symbols
        .iter()
        .map(|symbol| {
            if changed_ids.contains(&symbol.id.as_str()) {
                replace_body_hash(symbol, "changed")
            } else {
                symbol.clone()
            }
        })
        .collect();

    Snapshot {
        symbols,
        ..snapshot.clone()
    }
}

pub fn trace_changes(changed_ids: &[&str]) -> ImpactReport {
    let base = build_shop_snapshot(false);

    trace_impact(&base, &replace_bodies(&base, changed_ids))
}

pub fn describe_paths(touched_paths: &[TouchedPath]) -> Vec<(TouchedPathKind, String, String)> {
    touched_paths
        .iter()
        .map(|touched_path| {
            (
                touched_path.kind,
                touched_path.page_id.clone().unwrap_or_default(),
                touched_path.route.clone(),
            )
        })
        .collect()
}
