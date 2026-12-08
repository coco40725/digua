mod support;

use digua_core::impact::{ImpactReport, TouchedPath, TouchedPathKind, trace_impact};
use digua_core::schema::{
    EdgeKind, EntrypointKind, ExternalCall, ExternalCallKind, Snapshot, Symbol,
};
use support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
    replace_body_hash,
};

fn build_shop_snapshot(with_legacy_hook: bool) -> Snapshot {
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

fn replace_bodies(snapshot: &Snapshot, changed_ids: &[&str]) -> Snapshot {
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

fn trace_changes(changed_ids: &[&str]) -> ImpactReport {
    let base = build_shop_snapshot(false);

    trace_impact(&base, &replace_bodies(&base, changed_ids))
}

fn describe_paths(touched_paths: &[TouchedPath]) -> Vec<(TouchedPathKind, String, String)> {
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

#[test]
fn change_in_backend_service_touches_every_page_calling_that_api() {
    let report = trace_changes(&["cs:OrderService.Load"]);

    assert_eq!(
        describe_paths(&report.touched_paths),
        [
            (
                TouchedPathKind::Api,
                "ts:page:/dashboard".to_owned(),
                "Query.orders".to_owned()
            ),
            (
                TouchedPathKind::Api,
                "ts:page:/orders".to_owned(),
                "Query.orders".to_owned()
            ),
        ]
    );
}

#[test]
fn frontend_only_change_still_lands_on_its_api_path() {
    let report = trace_changes(&["ts:useOrders"]);

    assert_eq!(
        describe_paths(&report.touched_paths),
        [(
            TouchedPathKind::Api,
            "ts:page:/orders".to_owned(),
            "Query.orders".to_owned()
        )]
    );
    assert_eq!(report.touched_paths[0].change_ids, ["ts:useOrders"]);
}

#[test]
fn ui_components_off_every_api_path_become_one_screen_path() {
    let report = trace_changes(&["ts:Footer", "ts:FooterLink"]);
    let screen = &report.touched_paths[0];

    assert_eq!(report.touched_paths.len(), 1);
    assert_eq!(screen.kind, TouchedPathKind::Screen);
    assert_eq!(screen.change_ids, ["ts:Footer", "ts:FooterLink"]);
    assert!(
        screen
            .frontend_edges
            .iter()
            .any(|edge| edge.from == "ts:Footer" && edge.to == "ts:FooterLink")
    );
}

#[test]
fn removed_method_is_matched_on_the_base_routes() {
    let report = trace_impact(&build_shop_snapshot(true), &build_shop_snapshot(false));
    let removed = &report.touched_paths[0];

    assert_eq!(report.touched_paths.len(), 1);
    assert!(removed.from_base);
    assert_eq!(removed.route, "Query.orders");
    assert!(
        removed
            .frontend_edges
            .iter()
            .any(|edge| edge.to == "ts:useLegacy")
    );
    assert!(
        removed
            .backend_edges
            .iter()
            .any(|edge| edge.from == "cs:Query.orders" && edge.to == "cs:OrderService.Load")
    );
}

#[test]
fn backend_entry_no_page_calls_becomes_an_entry_path() {
    let report = trace_changes(&["cs:Cleanup.Run"]);

    assert_eq!(
        describe_paths(&report.touched_paths),
        [(TouchedPathKind::Entry, String::new(), "Cleanup".to_owned())]
    );
    assert_eq!(report.touched_paths[0].entry_ids, ["cs:Job.Cleanup"]);
}

#[test]
fn report_carries_every_page_route_but_only_the_touched_backend_trees() {
    let report = trace_changes(&["cs:Cleanup.Run"]);
    let page_routes: Vec<&str> = report
        .page_routes
        .iter()
        .map(|page_route| page_route.route.as_str())
        .collect();
    let tree_entries: Vec<&str> = report
        .backend_trees
        .iter()
        .map(|tree| tree.entry_id.as_str())
        .collect();

    assert_eq!(page_routes, ["/dashboard", "/orders"]);
    assert_eq!(tree_entries, ["cs:Job.Cleanup"]);
}

#[test]
fn graph_carries_every_node_of_a_touched_path_not_only_those_above_and_below_the_change() {
    let report = trace_changes(&["cs:OrderService.Load"]);
    let node_ids: Vec<&str> = report
        .graph
        .nodes
        .iter()
        .map(|node| node.id.as_str())
        .collect();

    assert!(node_ids.contains(&"cs:OrderMapper.Map"));
    assert!(node_ids.contains(&"table:customers"));
    assert!(!node_ids.contains(&"cs:Cleanup.Run"));
}

fn list_tree_targets(report: &ImpactReport) -> Vec<&str> {
    report
        .backend_trees
        .iter()
        .flat_map(|tree| &tree.edges)
        .map(|edge| edge.to.as_str())
        .collect()
}

#[test]
fn backend_tree_in_the_report_drops_calls_that_reach_no_table_and_no_change() {
    let report = trace_changes(&["cs:OrderService.Load"]);

    assert!(!list_tree_targets(&report).contains(&"cs:Clock.Now"));
}

#[test]
fn changed_method_that_reaches_no_table_stays_on_the_backend_tree() {
    let report = trace_changes(&["cs:Clock.Now"]);

    assert_eq!(report.touched_paths.len(), 2);
    assert!(list_tree_targets(&report).contains(&"cs:Clock.Now"));
}

#[test]
fn backend_tree_in_the_report_keeps_calls_that_reach_an_external_service() {
    let mut base = build_shop_snapshot(false);

    base.external_calls = vec![ExternalCall {
        from: "cs:Clock.Now".to_owned(),
        service: "Elasticsearch".to_owned(),
        kind: ExternalCallKind::Search,
        target: "SearchAsync orders".to_owned(),
        heuristic: false,
        location: None,
    }];

    let report = trace_impact(&base, &replace_bodies(&base, &["cs:OrderService.Load"]));

    assert!(list_tree_targets(&report).contains(&"cs:Clock.Now"));
}
