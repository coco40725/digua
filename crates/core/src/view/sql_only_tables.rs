use std::collections::BTreeSet;

use crate::graph::TableAliases;
use crate::schema::{SchemaColumn, SchemaTable, SchemaTableSource, Snapshot};
use crate::trace::sql::{is_same_table_name, parse_aliased_accesses};
use crate::view::ColumnAccess;

const ALL_COLUMNS: &str = "*";

/// 程式送出的 SQL 碰到、但結構來源裡沒有的表，當成來源是 `sql-only` 的表；欄位只有名字，取自碰到的欄位。
#[must_use]
pub fn list_sql_only_tables(
    head: &Snapshot,
    (schema_tables, table_aliases): (&[SchemaTable], &TableAliases),
    column_accesses: &[ColumnAccess],
) -> Vec<SchemaTable> {
    let accessed_names: BTreeSet<String> = head
        .db_access
        .iter()
        .flat_map(|access| parse_aliased_accesses(&access.sql, table_aliases))
        .map(|access| access.table)
        .collect();

    accessed_names
        .into_iter()
        .filter(|name| !has_schema(name, schema_tables))
        .map(|name| create_sql_only_table(name, column_accesses))
        .collect()
}

fn has_schema(name: &str, schema_tables: &[SchemaTable]) -> bool {
    schema_tables
        .iter()
        .any(|table| is_same_table_name(&table.name, name))
}

fn create_sql_only_table(name: String, column_accesses: &[ColumnAccess]) -> SchemaTable {
    let columns = list_used_columns(&name, column_accesses)
        .into_iter()
        .map(|column_name| SchemaColumn {
            name: column_name,
            type_name: String::new(),
            nullable: false,
            primary_key: false,
        })
        .collect();

    SchemaTable {
        name,
        source: SchemaTableSource::SqlOnly,
        source_path: String::new(),
        columns,
        indexes: Vec::new(),
        foreign_keys: Vec::new(),
    }
}

fn list_used_columns(table: &str, column_accesses: &[ColumnAccess]) -> Vec<String> {
    let mut columns: Vec<String> = column_accesses
        .iter()
        .filter(|access| access.table.eq_ignore_ascii_case(table))
        .flat_map(|access| access.columns.iter())
        .filter(|column| column.as_str() != ALL_COLUMNS)
        .cloned()
        .collect();

    columns.sort_by_key(|column| column.to_ascii_lowercase());
    columns.dedup_by(|later, earlier| later.eq_ignore_ascii_case(earlier));

    columns
}
