//! 功能：從 SQL 找出讀寫哪張表
//! 規則：走 EF Core 的存取先連到 `DbSet` 再連到資料表，手寫 SQL 直接連到資料表

use digua_core::graph::CodeGraph;
use digua_core::schema::Snapshot;
use digua_core::trace::{BackendTree, GraphEdgeKind, NodeLayer, trace_backend_trees};
use digua_core::view::architecture::{SystemClass, SystemUse, SystemUseKind};

use crate::fixtures::backend_trees::{build_orders_backend, find_tree};
use crate::fixtures::extensions::{build_shop_snapshot, compose_system_map};
use crate::fixtures::graph::trace_service_change_through;
use crate::fixtures::{backend_trees, extensions, graph};

/// 存訂單的方法寫入 `ShopDbContext.Orders`，再由它對應到 `orders`
#[test]
fn ef_core_write_goes_through_a_db_set_node_named_after_its_context() {
    let report = trace_service_change_through(Some(graph::ORDERS_DB_SET));
    let db_set = report
        .graph
        .nodes
        .iter()
        .find(|node| node.id == graph::ORDERS_DB_SET)
        .unwrap();
    let edges: Vec<(&str, &str, GraphEdgeKind)> = report
        .graph
        .edges
        .iter()
        .filter(|edge| edge.from == graph::ORDERS_DB_SET || edge.to == graph::ORDERS_DB_SET)
        .map(|edge| (edge.from.as_str(), edge.to.as_str(), edge.kind))
        .collect();

    assert_eq!(db_set.name, "ShopDbContext.Orders");
    assert_eq!(db_set.layer, NodeLayer::Backend);
    assert_eq!(
        edges,
        [
            (
                "cs:Api:OrderRepository.Save",
                graph::ORDERS_DB_SET,
                GraphEdgeKind::Writes
            ),
            (graph::ORDERS_DB_SET, "table:orders", GraphEdgeKind::Maps),
        ]
    );
}

/// 從 API 往下走，讀訂單的方法先到 `Orders` 這個 `DbSet`，再到 `orders`
#[test]
fn ef_core_access_reaches_the_table_through_its_db_set() {
    let mut snapshot = build_orders_backend();

    snapshot.db_access[0].via = Some(backend_trees::ORDERS_DB_SET.to_owned());

    let trees = trace_backend_trees(&CodeGraph::new(&snapshot));
    let tree = find_tree(&trees, "cs:Query.orders").unwrap();

    assert_eq!(
        list_tree_edges(tree),
        [
            (
                "cs:OrderRepository.Load",
                backend_trees::ORDERS_DB_SET,
                GraphEdgeKind::Reads
            ),
            (
                backend_trees::ORDERS_DB_SET,
                "table:orders",
                GraphEdgeKind::Maps
            ),
        ]
    );
}

/// 系統架構裡，存訂單的類別連到 `ShopDbContext`，`ShopDbContext` 再連到 `shop.orders`
#[test]
fn ef_core_access_goes_through_the_db_set_and_the_db_set_maps_to_the_table() {
    let mut snapshot = build_shop_snapshot();

    snapshot.db_access[0].via = Some(extensions::ORDERS_DB_SET.to_owned());

    let repository = find_system_class(&snapshot, "cs:Shop.Api.Orders.OrderRepository").unwrap();
    let db_context = find_system_class(&snapshot, "cs:Shop.Api.Data.ShopDbContext").unwrap();

    assert_eq!(
        repository.uses,
        [SystemUse {
            target: "class:cs:Shop.Api.Data.ShopDbContext".to_owned(),
            kind: SystemUseKind::Writes,
            member: Some("SaveAsync".to_owned()),
            target_member: Some("Orders".to_owned()),
            registration: None,
            structural: false,
        }]
    );
    assert_eq!(
        db_context.uses,
        [SystemUse {
            target: "table:shop.orders".to_owned(),
            kind: SystemUseKind::Maps,
            member: Some("Orders".to_owned()),
            target_member: None,
            registration: None,
            structural: false,
        }]
    );
}

/// 用手寫 SQL 存訂單的類別，直接連到 `shop.orders`，標成寫入
#[test]
fn hand_written_sql_reaches_the_table_directly() {
    let snapshot = build_shop_snapshot();
    let repository = find_system_class(&snapshot, "cs:Shop.Api.Orders.OrderRepository").unwrap();

    assert_eq!(
        repository.uses,
        [SystemUse {
            target: "table:shop.orders".to_owned(),
            kind: SystemUseKind::Writes,
            member: Some("SaveAsync".to_owned()),
            target_member: None,
            registration: None,
            structural: false,
        }]
    );
}

fn list_tree_edges(tree: &BackendTree) -> Vec<(&str, &str, GraphEdgeKind)> {
    tree.edges
        .iter()
        .filter(|edge| edge.from.contains("Repository") || edge.from.contains("DbContext"))
        .map(|edge| (edge.from.as_str(), edge.to.as_str(), edge.kind))
        .collect()
}

fn find_system_class(snapshot: &Snapshot, class_key: &str) -> Option<SystemClass> {
    compose_system_map(snapshot)?
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == class_key)
        .cloned()
}
