//! 功能：相依地圖
//! 規則：資料表和外部服務收成群組：資料表一組，HTTP 服務一組，其他服務照產品名稱分

use digua_core::schema::ExternalCallKind;

use crate::fixtures::dependency_demo::build_demo_map;
use crate::fixtures::dependency_map::{
    SERVICE_LOAD, SERVICE_PRICE, STORE_FIND, build_external_call, build_layered_backend, build_map,
    find_edge,
};
use crate::support::build_db_access;

/// 程式用到 orders 表、`payments.example.com` 和 Redis，分成資料庫、HTTP、Redis 三組，各有線連到用它的專案
#[test]
fn tables_and_services_become_external_groups_at_the_bottom() {
    let mut snapshot = build_layered_backend();

    snapshot.db_access = vec![build_db_access(STORE_FIND, "SELECT id FROM orders")];
    snapshot.external_calls = vec![
        build_external_call(SERVICE_LOAD, "payments.example.com", ExternalCallKind::Http),
        build_external_call(SERVICE_PRICE, "Redis", ExternalCallKind::Cache),
    ];

    let map = build_map(&snapshot);
    let root = map.find_level(None).unwrap();
    let group_ids: Vec<&str> = map
        .externals
        .iter()
        .map(|group| group.id.as_str())
        .collect();

    assert_eq!(group_ids, ["database", "http", "service:Redis"]);
    assert_eq!(
        map.service_groups
            .iter()
            .map(|(card, group)| (card.as_str(), group.as_str()))
            .collect::<Vec<_>>(),
        [
            ("external:Redis", "service:Redis"),
            ("external:payments.example.com", "http")
        ]
    );
    assert_eq!(
        find_edge(root, "backend:Ims.Infrastructure", "database").map(|edge| edge.count),
        Some(1)
    );
    assert_eq!(
        find_edge(root, "backend:Ims.Service", "service:Redis").map(|edge| edge.count),
        Some(1)
    );
}

/// 用到兩個 Elasticsearch 索引，收在同一組「Elasticsearch」裡，兩個名稱都列得出來
#[test]
fn services_of_one_product_share_a_group_named_by_the_product() {
    let mut snapshot = build_layered_backend();

    snapshot.external_calls = vec![
        build_external_call(
            SERVICE_LOAD,
            "Elasticsearch shop-orders",
            ExternalCallKind::Search,
        ),
        build_external_call(
            SERVICE_PRICE,
            "Elasticsearch legacy-orders",
            ExternalCallKind::Search,
        ),
        build_external_call(STORE_FIND, "Azure Blob", ExternalCallKind::Storage),
    ];

    let map = build_map(&snapshot);
    let groups: Vec<(String, Vec<String>, usize)> = map
        .externals
        .iter()
        .map(|group| (group.name.clone(), group.members.clone(), group.count))
        .collect();

    assert_eq!(
        groups,
        [
            (
                "Elasticsearch".to_owned(),
                vec![
                    "Elasticsearch legacy-orders".to_owned(),
                    "Elasticsearch shop-orders".to_owned()
                ],
                2
            ),
            ("Azure".to_owned(), vec!["Azure Blob".to_owned()], 1),
        ]
    );
}

/// 示範商店的資料庫群組列出 5 張表，共 6 筆引用
#[test]
fn demo_shop_database_group_lists_every_table_the_code_touches() {
    let map = build_demo_map().unwrap();
    let database = map
        .externals
        .iter()
        .find(|group| group.id == "database")
        .unwrap();

    assert_eq!(
        database.members,
        [
            "shop.customers",
            "shop.order_audit",
            "shop.order_items",
            "shop.orders",
            "shop.payments",
        ]
    );
    assert_eq!(database.count, 6);
}
