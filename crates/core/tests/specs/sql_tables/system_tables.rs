//! 功能：從 SQL 找出讀寫哪張表
//! 規則：資料庫內建的系統表不列，只列專案自己的表

use digua_core::trace::sql::SqlOperation;

use super::{build_usage, describe_accesses, list_usages};

/// 同一句查了 `information_schema`、`performance_schema` 和訂單表：只列訂單表
#[test]
fn database_system_views_are_not_application_tables() {
    let accesses = describe_accesses(
        "SELECT CURRENT_USER(), EXISTS (SELECT 1 FROM information_schema.USER_PRIVILEGES WHERE PRIVILEGE_TYPE = 'SUPER') AS HasSuper FROM shop.orders JOIN Performance_Schema.threads ON 1 = 1",
    );

    assert_eq!(
        accesses,
        [("shop.orders".to_owned(), SqlOperation::Select, false)]
    );
}

/// 條件裡查了 `information_schema` 的欄位：只列訂單表的欄位
#[test]
fn columns_of_database_system_views_are_not_listed() {
    let usages = list_usages(
        "SELECT o.id FROM shop.orders o WHERE EXISTS (SELECT 1 FROM information_schema.USER_PRIVILEGES p WHERE p.PRIVILEGE_TYPE = 'SUPER')",
    );

    assert_eq!(
        usages,
        [build_usage("shop.orders", SqlOperation::Select, &["id"])]
    );
}

/// 專案自己的表只是名字像系統表：照樣列出來
#[test]
fn a_table_merely_named_like_a_system_schema_is_kept() {
    let accesses = describe_accesses("SELECT id FROM shop.information_schema_notes");

    assert_eq!(
        accesses,
        [(
            "shop.information_schema_notes".to_owned(),
            SqlOperation::Select,
            false
        )]
    );
}
