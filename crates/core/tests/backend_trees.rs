mod support;

use digua_core::graph::CodeGraph;
use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::{BackendTree, GraphEdgeKind, trace_backend_trees};
use support::{build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

fn build_orders_backend() -> Snapshot {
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

fn find_tree<'trees>(trees: &'trees [BackendTree], entry_id: &str) -> Option<&'trees BackendTree> {
    trees.iter().find(|tree| tree.entry_id == entry_id)
}

#[test]
fn backend_tree_follows_implementations_down_to_the_tables_its_sql_touches() {
    let trees = trace_backend_trees(&CodeGraph::new(&build_orders_backend()));
    let tree = find_tree(&trees, "cs:Query.orders").unwrap();
    let table_edges: Vec<(&str, GraphEdgeKind)> = tree
        .edges
        .iter()
        .filter(|edge| edge.to.starts_with("table:"))
        .map(|edge| (edge.to.as_str(), edge.kind))
        .collect();

    assert_eq!(
        table_edges,
        [
            ("table:audit_log", GraphEdgeKind::Writes),
            ("table:orders", GraphEdgeKind::Reads)
        ]
    );
    assert!(!tree.truncated);
}

#[test]
fn backend_tree_lists_the_tables_with_their_operations() {
    let trees = trace_backend_trees(&CodeGraph::new(&build_orders_backend()));
    let tables: Vec<&str> = find_tree(&trees, "cs:Query.orders")
        .unwrap()
        .tables
        .iter()
        .map(|table| table.table.as_str())
        .collect();

    assert_eq!(tables, ["audit_log", "orders"]);
}

#[test]
fn backend_tree_stops_at_the_symbol_limit_and_says_so() {
    let mut symbols = vec![build_typed_entrypoint(
        "cs:Job.Run",
        "Job",
        EntrypointKind::Job,
    )];
    let mut edges = Vec::new();
    let mut previous = "cs:Job.Run".to_owned();

    for index in 0..500 {
        let current = format!("cs:Step{index}");

        symbols.push(build_symbol(&current, "hash"));
        edges.push(build_edge(&previous, &current, EdgeKind::Calls));
        previous = current;
    }

    let trees = trace_backend_trees(&CodeGraph::new(&build_snapshot(symbols, edges)));
    let tree = find_tree(&trees, "cs:Job.Run").unwrap();

    assert!(tree.truncated);
    assert_eq!(tree.edges.len(), 399);
}

#[test]
fn page_entries_get_no_backend_tree() {
    let symbols = vec![
        build_typed_entrypoint("ts:page:/orders", "/orders", EntrypointKind::Page),
        build_typed_entrypoint("cs:Query.orders", "Query.orders", EntrypointKind::Graphql),
    ];
    let trees = trace_backend_trees(&CodeGraph::new(&build_snapshot(symbols, Vec::new())));
    let entry_ids: Vec<&str> = trees.iter().map(|tree| tree.entry_id.as_str()).collect();

    assert_eq!(entry_ids, ["cs:Query.orders"]);
}

const ORDERS_DB_SET: &str = "cs:Shop:P:Shop.Data.ShopDbContext.Orders";

fn list_tree_edges(tree: &BackendTree) -> Vec<(&str, &str, GraphEdgeKind)> {
    tree.edges
        .iter()
        .filter(|edge| edge.from.contains("Repository") || edge.from.contains("DbContext"))
        .map(|edge| (edge.from.as_str(), edge.to.as_str(), edge.kind))
        .collect()
}

#[test]
fn ef_core_access_reaches_the_table_through_its_db_set() {
    let mut snapshot = build_orders_backend();

    snapshot.db_access[0].via = Some(ORDERS_DB_SET.to_owned());

    let trees = trace_backend_trees(&CodeGraph::new(&snapshot));
    let tree = find_tree(&trees, "cs:Query.orders").unwrap();

    assert_eq!(
        list_tree_edges(tree),
        [
            (
                "cs:OrderRepository.Load",
                ORDERS_DB_SET,
                GraphEdgeKind::Reads
            ),
            (ORDERS_DB_SET, "table:orders", GraphEdgeKind::Maps),
        ]
    );
}

#[test]
fn tables_a_tree_touches_stay_counted_on_the_querying_method() {
    let mut snapshot = build_orders_backend();

    snapshot.db_access[0].via = Some(ORDERS_DB_SET.to_owned());

    let trees = trace_backend_trees(&CodeGraph::new(&snapshot));
    let tables: Vec<&str> = find_tree(&trees, "cs:Query.orders")
        .unwrap()
        .tables
        .iter()
        .map(|table| table.table.as_str())
        .collect();

    assert_eq!(tables, ["audit_log", "orders"]);
}
