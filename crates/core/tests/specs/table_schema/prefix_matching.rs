//! 功能：讀出資料表結構
//! 規則：結構裡的表和 SQL 裡的表只差有沒有前綴時算同一張，前綴不同就是兩張

use digua_core::schema::{SchemaTable, SchemaTableSource};
use digua_core::view::{ReportInputs, compose_report_extensions};

use crate::fixtures::sql_only_tables::build_sql_snapshot;
use crate::fixtures::table_aliases::{MIXED_SPELLINGS, build_creative_snapshot};

/// migration 有 `orders`，SQL 寫 `shop.orders`，只列一次；沒有結構的 `shop.items` 另外列
#[test]
fn a_qualified_sql_table_with_an_unqualified_schema_table_is_not_listed_twice() {
    let schema = list_schema(
        &["SELECT id FROM shop.orders JOIN shop.items ON items.order_id = orders.id"],
        vec![build_migration_table("orders")],
    );

    assert_eq!(
        schema,
        [
            ("orders".to_owned(), SchemaTableSource::Migration),
            ("shop.items".to_owned(), SchemaTableSource::SqlOnly),
        ]
    );
}

/// migration 有 `billing.orders`，SQL 查 `shop.orders`，兩張都列
#[test]
fn the_same_table_name_in_another_schema_is_a_different_table() {
    let schema = list_schema(
        &["SELECT id FROM shop.orders"],
        vec![build_migration_table("billing.orders")],
    );

    assert_eq!(
        schema,
        [
            ("billing.orders".to_owned(), SchemaTableSource::Migration),
            ("shop.orders".to_owned(), SchemaTableSource::SqlOnly),
        ]
    );
}

/// SQL 有時寫 `creative`、有時寫 `adexchange.creative`，只列一張，欄位是兩邊加起來
#[test]
fn both_spellings_become_one_schema_entry_with_the_columns_of_both() {
    let snapshot = build_creative_snapshot("same", MIXED_SPELLINGS);
    let extensions = compose_report_extensions(&snapshot, &snapshot, ReportInputs::default());
    let schema: Vec<(&str, SchemaTableSource, Vec<&str>)> = extensions
        .schema
        .iter()
        .map(|table| {
            let columns = table
                .columns
                .iter()
                .map(|column| column.name.as_str())
                .collect();

            (table.name.as_str(), table.source, columns)
        })
        .collect();
    let accessed_tables: Vec<&str> = extensions
        .column_access
        .iter()
        .map(|access| access.table.as_str())
        .collect();

    assert_eq!(
        schema,
        [(
            "adexchange.creative",
            SchemaTableSource::SqlOnly,
            vec!["deleted", "id", "name"]
        )]
    );
    assert_eq!(
        accessed_tables,
        ["adexchange.creative", "adexchange.creative"]
    );
}

fn build_migration_table(name: &str) -> SchemaTable {
    SchemaTable {
        name: name.to_owned(),
        source: SchemaTableSource::Migration,
        source_path: "db/migrations/V1__init.sql".to_owned(),
        columns: Vec::new(),
        indexes: Vec::new(),
        foreign_keys: Vec::new(),
    }
}

fn list_schema(
    statements: &[&str],
    schema_tables: Vec<SchemaTable>,
) -> Vec<(String, SchemaTableSource)> {
    let snapshot = build_sql_snapshot(statements);
    let inputs = ReportInputs {
        schema_tables,
        ..ReportInputs::default()
    };
    let extensions = compose_report_extensions(&snapshot, &snapshot, inputs);

    extensions
        .schema
        .into_iter()
        .map(|table| (table.name, table.source))
        .collect()
}
