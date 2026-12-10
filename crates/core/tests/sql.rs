use digua_core::trace::sql::{SqlOperation, TableAccess, parse_table_accesses};

fn describe_accesses(sql: &str) -> Vec<(String, SqlOperation, bool)> {
    parse_table_accesses(sql)
        .into_iter()
        .map(
            |TableAccess {
                 table,
                 operation,
                 heuristic,
             }| (table, operation, heuristic),
        )
        .collect()
}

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

#[test]
fn dapper_list_parameter_is_parsed() {
    let accesses = describe_accesses("SELECT id FROM shop.orders WHERE id IN @Ids");

    assert_eq!(
        accesses,
        [("shop.orders".to_owned(), SqlOperation::Select, false)]
    );
}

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

#[test]
fn placeholder_in_table_name_becomes_a_wildcard() {
    let accesses = describe_accesses("SELECT id FROM report_day___digua_hole__");

    assert_eq!(
        accesses,
        [("report_day_*".to_owned(), SqlOperation::Select, false)]
    );
}

#[test]
fn unparsable_sql_falls_back_to_keywords() {
    let accesses = describe_accesses(
        "UPDATE shop.orders SET total = total + ? WHERE id = ? ON CONFLICT DO NOTHING ???",
    );

    assert_eq!(
        accesses,
        [("shop.orders".to_owned(), SqlOperation::Update, true)]
    );
}

#[test]
fn quoted_table_name_is_unquoted() {
    let accesses = describe_accesses("SELECT * FROM `shop`.`orders`");

    assert_eq!(
        accesses,
        [("shop.orders".to_owned(), SqlOperation::Select, false)]
    );
}

#[test]
fn statements_written_for_ef_core_parse_without_guessing() {
    let accesses: Vec<(String, SqlOperation, bool)> = [
        "SELECT * FROM shop_orders",
        "INSERT INTO customer_accounts (entity) VALUES (1)",
        "UPDATE flow_state SET entity = 1",
        "DELETE FROM audit_log",
    ]
    .iter()
    .flat_map(|sql| describe_accesses(sql))
    .collect();

    assert_eq!(
        accesses,
        [
            ("shop_orders".to_owned(), SqlOperation::Select, false),
            ("customer_accounts".to_owned(), SqlOperation::Insert, false),
            ("flow_state".to_owned(), SqlOperation::Update, false),
            ("audit_log".to_owned(), SqlOperation::Delete, false),
        ]
    );
}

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
