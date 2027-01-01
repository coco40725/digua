mod column_owners;
mod db_set_links;
mod db_set_reads;
mod different_prefixes;
mod guesses;
mod letter_case;
mod missing_prefixes;
mod operations;
mod runtime_names;
mod system_tables;
mod touched_columns;

use digua_core::trace::sql::{
    SqlOperation, TableAccess, parse_column_usages, parse_table_accesses,
};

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
