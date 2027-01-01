//! 功能：讀出資料表結構
//! 規則：索引沒取名時，用它的欄位名稱當名字

use crate::fixtures::schema_sources::merge_orders_script;

/// 訂單加一個沒取名的索引，包含 `id` 和 `customer_id`：名字是 `id_customer_id`；有取名的照原本的名字
#[test]
fn unnamed_index_is_named_after_its_columns() {
    let tables = merge_orders_script(
        "ALTER TABLE orders ADD INDEX (id, customer_id), ADD INDEX ix_buyer (customer_id);",
    );
    let names: Vec<&str> = tables[1]
        .indexes
        .iter()
        .map(|index| index.name.as_str())
        .collect();

    assert_eq!(
        names,
        ["PRIMARY", "ux_customer", "id_customer_id", "ix_buyer"]
    );
}

/// 用 `CREATE INDEX` 另外建、也沒取名：名字是 `customer_id_id`
#[test]
fn unnamed_index_created_on_its_own_is_named_after_its_columns() {
    let tables = merge_orders_script("CREATE INDEX ON orders (customer_id, id);");
    let created = tables[1].indexes.last().unwrap();

    assert_eq!(created.name, "customer_id_id");
}
