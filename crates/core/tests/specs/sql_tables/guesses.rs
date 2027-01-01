//! 功能：從 SQL 找出讀寫哪張表
//! 規則：SQL 的語法讀不懂時，改用關鍵字找表，並標成推測

use digua_core::trace::sql::SqlOperation;

use super::describe_accesses;

/// `UPDATE` 後面有讀不懂的語法：還是找得到被改的表，標成推測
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

/// 讀得懂的查詢、新增、修改、刪除：都不標推測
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

/// `ON DUPLICATE KEY UPDATE` 後面接的是欄位：不會當成表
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

/// `FROM` 後面是括號包起來的查詢：列出裡面那張表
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

/// `EXTRACT(YEAR FROM …)` 和 `FOR UPDATE`：都不會多列一張表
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

/// `UPDATE IGNORE` 列出後面的表名；`FROM @Table` 是參數，不列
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

/// 讀不懂的 SQL 有三句，依序是刪除、新增、修改：三張表各自記成刪除、新增、修改
#[test]
fn every_statement_keeps_its_own_operation_when_guessing() {
    let accesses = describe_accesses(
        "DELETE FROM shop.carts WHERE id = ? ???; INSERT INTO shop.cart_log (id) VALUES (1); UPDATE shop.orders SET total = 0",
    );

    assert_eq!(
        accesses,
        [
            ("shop.cart_log".to_owned(), SqlOperation::Insert, true),
            ("shop.carts".to_owned(), SqlOperation::Delete, true),
            ("shop.orders".to_owned(), SqlOperation::Update, true),
        ]
    );
}

/// 讀不懂的 `WITH … UPDATE`：被改的表記成修改，`WITH` 裡查的表記成讀取
#[test]
fn write_after_a_common_table_is_still_a_write_when_guessing() {
    let accesses = describe_accesses(
        "WITH late (id) AS (SELECT id FROM shop.shipments) UPDATE shop.orders SET late = 1 WHERE id = ? ???",
    );

    assert_eq!(
        accesses,
        [
            ("shop.orders".to_owned(), SqlOperation::Update, true),
            ("shop.shipments".to_owned(), SqlOperation::Select, true),
        ]
    );
}

/// 讀不懂的 `SELECT`，字串寫著 `FROM shop.fake`、註解寫著 `UPDATE shop.old`：只列真正查的那張表
#[test]
fn keywords_inside_strings_and_comments_are_not_tables() {
    let accesses = describe_accesses(
        "SELECT 'FROM shop.fake' /* UPDATE shop.old */ FROM shop.orders WHERE id = ? ???",
    );

    assert_eq!(
        accesses,
        [("shop.orders".to_owned(), SqlOperation::Select, true)]
    );
}
