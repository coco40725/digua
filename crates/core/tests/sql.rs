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

#[test]
fn a_table_name_that_is_wholly_a_placeholder_is_left_out() {
    let whole =
        describe_accesses("SELECT EXISTS(SELECT 1 FROM __digua_hole__ WHERE Name = @Name);");
    let qualified = describe_accesses(
        "UPDATE adexchange.__digua_hole__ SET __digua_hole__ = @NewJsonString WHERE __digua_hole__ = @PrimaryKey;",
    );

    assert_eq!(whole, []);
    assert_eq!(qualified, []);
}

#[test]
fn placeholders_standing_alone_are_dropped_before_parsing() {
    let accesses = describe_accesses(
        "SELECT __digua_hole__, SUM(fLandingClick) AS fLandingClick FROM ( SELECT DATE(LogTime) AS LogTime, c.CreativeID, __digua_hole__fLandingClick FROM dsp_report.landing_osdevice_cache c JOIN dsp_report.synced_creative s ON c.CreativeID = s.CreativeId WHERE s.AdvertiserId IN @AdvertiserIds __digua_hole__ ) x GROUP BY __digua_hole__, LogTime",
    );

    assert_eq!(
        accesses,
        [
            (
                "dsp_report.landing_osdevice_cache".to_owned(),
                SqlOperation::Select,
                false
            ),
            (
                "dsp_report.synced_creative".to_owned(),
                SqlOperation::Select,
                false
            ),
        ]
    );
}

#[test]
fn keyword_fallback_skips_the_column_after_on_duplicate_key_update() {
    let accesses = describe_accesses(
        "INSERT INTO auth.email_domain_blocklist (Domain, Source) VALUES __digua_hole__ ON DUPLICATE KEY UPDATE Domain = Domain",
    );

    assert_eq!(
        accesses,
        [(
            "auth.email_domain_blocklist".to_owned(),
            SqlOperation::Insert,
            true
        )]
    );
}

#[test]
fn keyword_fallback_reads_the_table_inside_a_derived_table_not_its_select() {
    let accesses = describe_accesses(
        "SELECT COUNT(*) FROM ( SELECT id FROM adexchange.coverbanner WHERE id IN @Ids LOCK IN SHARE MODE ) t",
    );

    assert_eq!(
        accesses,
        [(
            "adexchange.coverbanner".to_owned(),
            SqlOperation::Select,
            true
        )]
    );
}

#[test]
fn keyword_fallback_skips_from_inside_a_function_call_and_for_update() {
    let accesses = describe_accesses(
        "SELECT EXTRACT(YEAR FROM created_at) FROM shop.orders WHERE id = ? ??? FOR UPDATE",
    );

    assert_eq!(
        accesses,
        [("shop.orders".to_owned(), SqlOperation::Select, true)]
    );
}

#[test]
fn keyword_fallback_skips_parameters_and_keeps_modifiers_off_the_name() {
    let accesses = describe_accesses(
        "UPDATE IGNORE shop.orders SET total = 0 WHERE id = ? ???; SELECT * FROM @Table",
    );

    assert_eq!(
        accesses,
        [("shop.orders".to_owned(), SqlOperation::Update, true)]
    );
}
