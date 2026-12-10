use digua_core::trace::sql::{SqlOperation, parse_column_usages};

fn list_usages(sql: &str) -> Vec<(String, SqlOperation, Vec<String>)> {
    parse_column_usages(sql)
        .into_iter()
        .map(|usage| (usage.table, usage.operation, usage.columns))
        .collect()
}

fn build_usage(
    table: &str,
    operation: SqlOperation,
    columns: &[&str],
) -> (String, SqlOperation, Vec<String>) {
    (
        table.to_owned(),
        operation,
        columns.iter().map(|column| (*column).to_owned()).collect(),
    )
}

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

#[test]
fn sql_the_parser_cannot_read_has_no_column_usage() {
    assert_eq!(list_usages("SELEC id FORM shop.orders"), Vec::new());
}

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

#[test]
fn placeholder_columns_are_left_out_but_named_columns_stay() {
    let usages = list_usages(
        "UPDATE adexchange.campaign SET __digua_hole__ name = @Name, UnitPrice = @UnitPrice WHERE campid = @Campid;",
    );
    let partial =
        list_usages("UPDATE shop.items SET customLabel__digua_hole__ = @Label WHERE id = @Id");

    assert_eq!(
        usages,
        [build_usage(
            "adexchange.campaign",
            SqlOperation::Update,
            &["name", "UnitPrice"]
        )]
    );
    assert_eq!(
        partial,
        [build_usage(
            "shop.items",
            SqlOperation::Update,
            &["customLabel*"]
        )]
    );
}
