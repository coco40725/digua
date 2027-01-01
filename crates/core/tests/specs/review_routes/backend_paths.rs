//! 功能：MR 審核的路徑
//! 規則：API 的後端部分穿過介面，一路走到它讀寫的資料表

use digua_core::graph::CodeGraph;
use digua_core::trace::{GraphEdgeKind, trace_backend_trees};

use crate::fixtures::backend_trees::{ORDERS_DB_SET, build_orders_backend, find_tree};

/// `Query.orders` 隔著介面走到兩張表，`audit_log` 標寫入、`orders` 標讀取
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

/// `Query.orders` 碰到的表列出 `audit_log` 和 `orders`
#[test]
fn backend_tree_lists_the_tables_it_reaches() {
    let trees = trace_backend_trees(&CodeGraph::new(&build_orders_backend()));
    let tables: Vec<&str> = find_tree(&trees, "cs:Query.orders")
        .unwrap()
        .tables
        .iter()
        .map(|table| table.table.as_str())
        .collect();

    assert_eq!(tables, ["audit_log", "orders"]);
}

/// 讀訂單改走 EF Core 時，碰到的表仍然列出同樣兩張
#[test]
fn tables_stay_listed_when_read_through_a_db_set() {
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
