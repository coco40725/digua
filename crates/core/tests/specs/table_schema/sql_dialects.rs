//! 功能：讀出資料表結構
//! 規則：SQL 檔用 MySQL 語法讀不懂時，改用 PostgreSQL 語法再讀一次

use digua_core::trace::sql::merge_schema_sources;

use crate::fixtures::schema_sources::build_script;

/// 同一個檔案裡一句 MySQL、一句只有 PostgreSQL 才有的寫法：兩張表都讀得到，沒有讀不懂的語句
#[test]
fn postgres_only_statement_is_read_next_to_a_mysql_one() {
    let script = build_script(
        "schema.sql",
        "CREATE TABLE `carts` (id INT);\nCREATE TABLE events (id INT, tags TEXT[] NOT NULL, payload JSONB DEFAULT '{}'::jsonb);",
    );
    let merged = merge_schema_sources(Some(&script), &[], &[]);
    let names: Vec<&str> = merged
        .tables
        .iter()
        .map(|table| table.name.as_str())
        .collect();

    assert_eq!(names, ["carts", "events"]);
    assert_eq!(merged.unparsed_statements, Vec::<String>::new());
}
