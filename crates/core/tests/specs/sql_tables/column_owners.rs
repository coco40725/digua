//! 功能：從 SQL 找出讀寫哪張表
//! 規則：欄位歸到它所屬的那張表；看不出是哪張表的就不列

use digua_core::trace::sql::SqlOperation;

use super::{build_usage, list_usages};

/// 兩張表各有別名：欄位照別名分到各自的表
#[test]
fn select_columns_are_split_by_their_table_alias() {
    let usages = list_usages(
        "SELECT o.id, o.customer_id, o.total FROM shop.orders o JOIN shop.order_items i ON i.order_id = o.id WHERE o.id = @Id",
    );

    assert_eq!(
        usages,
        [
            build_usage(
                "shop.orders",
                SqlOperation::Select,
                &["id", "customer_id", "total"]
            ),
            build_usage("shop.order_items", SqlOperation::Select, &["order_id"]),
        ]
    );
}

/// 欄位前面寫表名、沒寫 schema：對得到有 schema 的那張表
#[test]
fn column_qualified_by_the_table_name_without_schema_belongs_to_that_table() {
    let usages = list_usages(
        "SELECT orders.id FROM shop.orders JOIN shop.payments ON payments.order_id = orders.id",
    );

    assert_eq!(
        usages,
        [
            build_usage("shop.orders", SqlOperation::Select, &["id"]),
            build_usage("shop.payments", SqlOperation::Select, &["order_id"]),
        ]
    );
}

/// 只查一張表：沒寫表名的欄位都算這張表的
#[test]
fn unqualified_columns_belong_to_the_only_table() {
    let usages = list_usages("SELECT id, customer_id FROM shop.orders WHERE status = @Status");

    assert_eq!(
        usages,
        [build_usage(
            "shop.orders",
            SqlOperation::Select,
            &["id", "customer_id", "status"]
        )]
    );
}

/// 查兩張表、欄位沒寫是哪一張：不列這個欄位
#[test]
fn unqualified_column_with_two_tables_is_left_out() {
    let usages = list_usages(
        "SELECT total, o.id FROM shop.orders o JOIN shop.payments p ON p.order_id = o.id",
    );

    assert_eq!(
        usages,
        [
            build_usage("shop.orders", SqlOperation::Select, &["id"]),
            build_usage("shop.payments", SqlOperation::Select, &["order_id"]),
        ]
    );
}

/// SQL 的語法讀不懂：不列任何欄位
#[test]
fn sql_the_parser_cannot_read_has_no_column_usage() {
    assert_eq!(list_usages("SELEC id FORM shop.orders"), Vec::new());
}
