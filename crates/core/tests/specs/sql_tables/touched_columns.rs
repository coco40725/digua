//! 功能：從 SQL 找出讀寫哪張表
//! 規則：讀取列查到的和條件用到的欄位，修改和新增列寫進去的，刪除列條件用到的

use digua_core::trace::sql::SqlOperation;
use digua_core::view::compose_report_extensions;

use crate::fixtures::extensions::{build_inputs, build_shop_snapshot};

use super::{build_usage, list_usages};

/// `UPDATE` 改兩個欄位、用編號當條件：只列被改的兩個
#[test]
fn update_reports_only_the_columns_it_sets() {
    let usages =
        list_usages("UPDATE shop.orders SET total = @Total, updated_at = NOW() WHERE id = @Id");

    assert_eq!(
        usages,
        [build_usage(
            "shop.orders",
            SqlOperation::Update,
            &["total", "updated_at"]
        )]
    );
}

/// `INSERT` 的資料是從別張表查來的：寫入和讀取的欄位分開列
#[test]
fn insert_reports_its_column_list_and_reads_from_the_source_query() {
    let usages = list_usages(
        "INSERT INTO shop.order_audit (order_id, total) SELECT o.id, o.total FROM shop.orders o",
    );

    assert_eq!(
        usages,
        [
            build_usage(
                "shop.order_audit",
                SqlOperation::Insert,
                &["order_id", "total"]
            ),
            build_usage("shop.orders", SqlOperation::Select, &["id", "total"]),
        ]
    );
}

/// `DELETE` 用訂單編號當條件：列出訂單編號
#[test]
fn delete_reports_the_columns_in_its_condition() {
    let usages = list_usages("DELETE FROM shop.order_items WHERE order_id = @Id");

    assert_eq!(
        usages,
        [build_usage(
            "shop.order_items",
            SqlOperation::Delete,
            &["order_id"]
        )]
    );
}

/// `SELECT *`：用 `*` 表示全部欄位，條件用到的欄位也列
#[test]
fn star_select_is_reported_as_every_column() {
    let usages = list_usages("SELECT * FROM shop.orders WHERE id IN @Ids");

    assert_eq!(
        usages,
        [build_usage(
            "shop.orders",
            SqlOperation::Select,
            &["*", "id"]
        )]
    );
}

/// 報告記下存訂單的方法改了 `shop.orders` 的 `total`，並附上那句 SQL
#[test]
fn column_access_lists_the_columns_each_method_touches() {
    let snapshot = build_shop_snapshot();
    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());

    insta::assert_json_snapshot!(extensions.column_access);
}

/// `WITH` 後面接 `UPDATE`：被改的表列出寫進去的欄位
#[test]
fn update_after_a_common_table_reports_the_columns_it_sets() {
    let usages = list_usages(
        "WITH late AS (SELECT id FROM shop.shipments) UPDATE shop.orders SET total = 0 WHERE id = @Id",
    );

    assert!(
        usages.contains(&build_usage(
            "shop.orders",
            SqlOperation::Update,
            &["total"]
        )),
        "{usages:?}"
    );
}
