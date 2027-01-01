//! 功能：從 SQL 找出讀寫哪張表
//! 規則：同名的表有兩個以上不同前綴時，各算各的，不合併

use digua_core::graph::TableAliases;

use crate::fixtures::table_aliases::{build_mixed_spelling_view, list_table_node_ids};

/// 有 `billing.orders` 和 `shop.orders` 時，只寫 `orders` 的自己算一張
#[test]
fn an_unqualified_name_with_two_schemas_stays_its_own_table() {
    let aliases = TableAliases::new(["orders", "billing.orders", "shop.orders"]);

    assert_eq!(aliases.resolve("orders"), "orders");
    assert_eq!(aliases.resolve("shop.orders"), "shop.orders");
    assert_eq!(aliases.resolve("billing.orders"), "billing.orders");
}

/// 讀 `billing.creative`、改 `adexchange.creative`，圖上是兩張表
#[test]
fn two_different_schemas_keep_two_table_nodes() {
    let view = build_mixed_spelling_view([
        "SELECT id FROM billing.creative",
        "UPDATE adexchange.creative SET deleted = 1",
    ]);

    assert_eq!(
        list_table_node_ids(&view),
        ["table:adexchange.creative", "table:billing.creative"]
    );
}
