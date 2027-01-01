//! 功能：從 SQL 找出讀寫哪張表
//! 規則：SQL 碰到的每一張表都會列出來，並分成讀取、新增、修改、刪除

use digua_core::trace::sql::SqlOperation;

use super::describe_accesses;

/// `UPDATE` 的條件裡有子查詢：被改的表記成修改，子查詢查的表記成讀取
#[test]
fn update_target_is_an_update_and_subquery_tables_are_selects() {
    let accesses = describe_accesses(
        "UPDATE shop.orders SET total = 0 WHERE customer_id IN (SELECT id FROM shop.customers)",
    );

    assert_eq!(
        accesses,
        [
            ("shop.customers".to_owned(), SqlOperation::Select, false),
            ("shop.orders".to_owned(), SqlOperation::Update, false),
        ]
    );
}

/// `INSERT` 的表記成新增，`DELETE` 的表記成刪除
#[test]
fn insert_and_delete_targets_get_their_operation() {
    let insert = describe_accesses("INSERT INTO shop.orders (id) VALUES (@Id)");
    let delete = describe_accesses("DELETE FROM shop.order_archive WHERE id = @Id");

    assert_eq!(
        insert,
        [("shop.orders".to_owned(), SqlOperation::Insert, false)]
    );
    assert_eq!(
        delete,
        [("shop.order_archive".to_owned(), SqlOperation::Delete, false)]
    );
}

/// 一段 SQL 寫了兩句：兩句碰到的表都列出來
#[test]
fn every_statement_is_read() {
    let accesses = describe_accesses(
        "DELETE FROM shop.carts WHERE id = @Id; INSERT INTO shop.cart_log (id) VALUES (@Id)",
    );
    let tables: Vec<&str> = accesses
        .iter()
        .map(|(table, _, _)| table.as_str())
        .collect();

    assert_eq!(tables, ["shop.cart_log", "shop.carts"]);
}

/// 條件寫成 Dapper 的 `IN @Ids`：表照樣找得到
#[test]
fn dapper_list_parameter_is_parsed() {
    let accesses = describe_accesses("SELECT id FROM shop.orders WHERE id IN @Ids");

    assert_eq!(
        accesses,
        [("shop.orders".to_owned(), SqlOperation::Select, false)]
    );
}

/// 表名用反引號包起來：列出來的名字不帶反引號
#[test]
fn quoted_table_name_is_unquoted() {
    let accesses = describe_accesses("SELECT * FROM `shop`.`orders`");

    assert_eq!(
        accesses,
        [("shop.orders".to_owned(), SqlOperation::Select, false)]
    );
}

/// `WITH` 後面接 `UPDATE`、`DELETE`、`INSERT`：被寫的表記成修改、刪除、新增，`WITH` 裡查的表記成讀取
#[test]
fn write_after_a_common_table_is_a_write() {
    let writes = [
        (
            "UPDATE shop.orders SET late = 1 WHERE id IN (SELECT id FROM late_ids)",
            SqlOperation::Update,
        ),
        (
            "DELETE FROM shop.orders WHERE id IN (SELECT id FROM late_ids)",
            SqlOperation::Delete,
        ),
        (
            "INSERT INTO shop.orders (id) SELECT id FROM late_ids",
            SqlOperation::Insert,
        ),
    ];

    for (statement, operation) in writes {
        let accesses = describe_accesses(&format!(
            "WITH late_ids AS (SELECT id FROM shop.shipments) {statement}"
        ));

        assert!(
            accesses.contains(&("shop.orders".to_owned(), operation, false)),
            "{accesses:?}"
        );
        assert!(
            accesses.contains(&("shop.shipments".to_owned(), SqlOperation::Select, false)),
            "{accesses:?}"
        );
    }
}

/// `REPLACE INTO` 的表記成新增
#[test]
fn replace_is_an_insert() {
    assert_eq!(
        describe_accesses("REPLACE INTO shop.orders (id) VALUES (1)"),
        [("shop.orders".to_owned(), SqlOperation::Insert, false)]
    );
}
