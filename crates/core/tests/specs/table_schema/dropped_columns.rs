//! 功能：讀出資料表結構
//! 規則：migration 刪掉欄位時，索引裡的那一欄、用到它的外鍵也一起拿掉

use digua_core::schema::{SchemaForeignKey, SchemaTable};

use crate::fixtures::schema_sources::merge_orders_script;

/// 訂單刪掉 `customer_id`：只有這一欄的索引和外鍵都不見，兩欄的索引剩 `id`
#[test]
fn dropped_column_leaves_indexes_and_foreign_keys() {
    let tables = merge_orders_script(
        "ALTER TABLE orders ADD KEY ix_pair (id, customer_id);\nALTER TABLE orders DROP COLUMN Customer_Id;",
    );

    assert_eq!(
        describe_indexes(&tables[1]),
        [("PRIMARY", "id".to_owned()), ("ix_pair", "id".to_owned())]
    );
    assert_eq!(tables[1].foreign_keys, [] as [SchemaForeignKey; 0]);
}

/// 客戶表刪掉 `id`：訂單指向它的外鍵不見，指向 `code` 的還在，用名字也刪得掉
#[test]
fn dropped_column_takes_the_foreign_keys_that_point_at_it() {
    let added = "ALTER TABLE customers ADD COLUMN code INT;\nALTER TABLE orders ADD COLUMN code INT, ADD CONSTRAINT fk_code FOREIGN KEY (code) REFERENCES customers (code);\nALTER TABLE customers DROP COLUMN id;";
    let kept = merge_orders_script(added);
    let removed = merge_orders_script(&format!(
        "{added}\nALTER TABLE orders DROP FOREIGN KEY fk_code;"
    ));

    assert_eq!(kept[1].foreign_keys.len(), 1);
    assert_eq!(kept[1].foreign_keys[0].references, ["code"]);
    assert_eq!(removed[1].foreign_keys, [] as [SchemaForeignKey; 0]);
}

/// 訂單刪掉自己的 `id`：訂單的外鍵指到客戶表的 `id`，同名但不是同一欄，所以留著
#[test]
fn foreign_key_to_a_column_with_the_same_name_in_another_table_stays() {
    let tables = merge_orders_script("ALTER TABLE orders DROP COLUMN id;");

    assert_eq!(tables[1].foreign_keys.len(), 1);
    assert_eq!(
        describe_indexes(&tables[1]),
        [("ux_customer", "customer_id".to_owned())]
    );
}

/// 客戶表加了 `customer_id` 又刪掉：訂單自己也有同名的欄位，它的外鍵不受影響
#[test]
fn dropping_a_same_named_column_elsewhere_keeps_the_foreign_key() {
    let tables = merge_orders_script(
        "ALTER TABLE customers ADD COLUMN customer_id INT;\nALTER TABLE customers DROP COLUMN customer_id;",
    );

    assert_eq!(tables[1].foreign_keys.len(), 1);
}

fn describe_indexes(table: &SchemaTable) -> Vec<(&str, String)> {
    table
        .indexes
        .iter()
        .map(|index| (index.name.as_str(), index.columns.join("+")))
        .collect()
}
