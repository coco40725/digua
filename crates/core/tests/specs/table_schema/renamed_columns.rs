//! 功能：讀出資料表結構
//! 規則：migration 修改或改名欄位時，結構跟著改，索引和外鍵裡的欄位名也一起改

use crate::fixtures::schema_sources::merge_orders_script;

/// 把 `customer_id` 改成 `BIGINT NOT NULL`，型別和不可為空都更新
#[test]
fn modified_column_takes_new_type_and_nullability() {
    let tables = merge_orders_script(
        "ALTER TABLE orders MODIFY COLUMN `customer_id` BIGINT NOT NULL COMMENT 'buyer', ALGORITHM = INPLACE, LOCK = NONE;",
    );
    let column = &tables[1].columns[1];

    assert_eq!(
        (column.type_name.as_str(), column.nullable),
        ("bigint", false)
    );
}

/// 修改欄位時沒寫 `NOT NULL`，一般欄位變成可以是空的，主鍵仍是主鍵，也不能是空的
#[test]
fn modified_column_turns_nullable_unless_it_is_the_primary_key() {
    let tables = merge_orders_script(
        "ALTER TABLE orders MODIFY customer_id INT NOT NULL;\nALTER TABLE orders MODIFY customer_id INT, MODIFY id INT;",
    );
    let columns = &tables[1].columns;

    assert!(columns[1].nullable);
    assert!(columns[0].primary_key && !columns[0].nullable);
}

/// 訂單的 `customer_id` 改名成 `buyer_id`，索引和外鍵跟著改；客戶表的 `id` 改名，訂單表指向它的外鍵也跟著改
#[test]
fn changed_column_is_renamed_in_indexes_and_foreign_keys() {
    let tables = merge_orders_script(
        "ALTER TABLE orders CHANGE COLUMN customer_id buyer_id BIGINT NOT NULL;\nALTER TABLE customers CHANGE id customer_no BIGINT NOT NULL;",
    );
    let orders = &tables[1];

    assert_eq!(orders.columns[1].name, "buyer_id");
    assert_eq!(orders.columns[0].name, "id");
    assert_eq!(orders.indexes[1].columns, ["buyer_id"]);
    assert_eq!(orders.indexes[0].columns, ["id"]);
    assert_eq!(orders.foreign_keys[0].columns, ["buyer_id"]);
    assert_eq!(orders.foreign_keys[0].references, ["customer_no"]);
}
