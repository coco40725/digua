//! 功能：讀出資料表結構
//! 規則：SQL 檔裡讀不懂的句子略過並記下來，其他句子照樣套用

use digua_core::schema::SchemaTableSource;
use digua_core::trace::sql::merge_schema_sources;

use crate::fixtures::schema_sources::{build_script, list_sources};

/// 一句 `LOCK TABLES` 讀不懂，記下檔名和原句，後面建立的商品表照樣讀到
#[test]
fn statement_the_parser_cannot_read_is_reported_and_the_rest_still_applies() {
    let dump = build_script(
        "schema.sql",
        "LOCK TABLES shop.customers WRITE GARBAGE;\nCREATE TABLE shop.products (id INT NOT NULL);",
    );
    let merged = merge_schema_sources(Some(&dump), &[], &[]);

    assert_eq!(
        list_sources(&merged.tables),
        [("shop.products", SchemaTableSource::Dump, "schema.sql")]
    );
    assert_eq!(merged.unparsed_statements.len(), 1);
    assert!(merged.unparsed_statements[0].starts_with("schema.sql: LOCK TABLES"));
}
