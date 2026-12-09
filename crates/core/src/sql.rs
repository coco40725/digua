mod column_reader;
mod column_usage;
mod ddl_parts;
mod merged_schema;
mod schema_catalog;
mod sql_operation;
mod sql_script;
mod table_access;

pub use column_reader::parse_column_usages;
pub use column_usage::ColumnUsage;
pub use merged_schema::MergedSchema;
pub use schema_catalog::SchemaCatalog;
pub use sql_operation::SqlOperation;
pub use sql_script::SqlScript;
pub use table_access::TableAccess;

use std::collections::{BTreeMap, BTreeSet};
use std::ops::ControlFlow;

use sqlparser::ast::{Statement, visit_relations};
use sqlparser::dialect::MySqlDialect;
use sqlparser::parser::Parser;

use crate::schema::{SchemaTable, SchemaTableSource};

const HOLE: &str = "__digua_hole__";
const TABLE_KEYWORDS: [&str; 4] = ["FROM", "JOIN", "INTO", "UPDATE"];
const MIGRATION_VERSION_SEPARATOR: &str = "__";
const SYSTEM_SCHEMAS: [&str; 5] = [
    "information_schema",
    "performance_schema",
    "mysql",
    "sys",
    "pg_catalog",
];

#[must_use]
pub fn parse_table_accesses(sql: &str) -> Vec<TableAccess> {
    let prepared = rewrite_list_parameters(sql);
    let accesses: BTreeSet<TableAccess> = match Parser::parse_sql(&MySqlDialect {}, &prepared) {
        Ok(statements) => statements
            .iter()
            .flat_map(collect_statement_accesses)
            .collect(),
        Err(_) => collect_keyword_accesses(&prepared).into_iter().collect(),
    };

    accesses
        .into_iter()
        .filter(|access| !is_system_table(&access.table))
        .collect()
}

fn is_system_table(table: &str) -> bool {
    let schema = table.split_once('.').map_or("", |(schema, _)| schema);

    SYSTEM_SCHEMAS
        .iter()
        .any(|system_schema| schema.eq_ignore_ascii_case(system_schema))
}

fn rewrite_list_parameters(sql: &str) -> String {
    let words: Vec<&str> = sql.split_whitespace().collect();
    let mut rewritten: Vec<String> = Vec::with_capacity(words.len());

    for (position, word) in words.iter().enumerate() {
        let follows_in = position > 0 && words[position - 1].eq_ignore_ascii_case("IN");

        rewritten.push(if follows_in && word.starts_with('@') {
            wrap_list_parameter(word)
        } else {
            (*word).to_owned()
        });
    }

    rewritten.join(" ")
}

fn wrap_list_parameter(word: &str) -> String {
    let name_length = word
        .char_indices()
        .skip(1)
        .find(|(_, character)| !character.is_alphanumeric() && *character != '_')
        .map_or(word.len(), |(index, _)| index);
    let (name, rest) = word.split_at(name_length);

    format!("({name}){rest}")
}

fn collect_statement_accesses(statement: &Statement) -> Vec<TableAccess> {
    let statement_text = statement.to_string();
    let leading_keyword = statement_text.split_whitespace().next().unwrap_or_default();
    let operation = SqlOperation::classify(leading_keyword);
    let mut tables: Vec<String> = Vec::new();

    let _ = visit_relations(statement, |relation| {
        let relation_name = relation.to_string();

        tables.push(normalize_table_name(&relation_name));

        ControlFlow::<()>::Continue(())
    });

    tables
        .into_iter()
        .enumerate()
        .map(|(position, table)| TableAccess {
            table,
            operation: if position == 0 {
                operation
            } else {
                SqlOperation::Select
            },
            heuristic: false,
        })
        .collect()
}

fn collect_keyword_accesses(sql: &str) -> Vec<TableAccess> {
    let words: Vec<&str> = sql
        .split(|character: char| character.is_whitespace() || "(),;".contains(character))
        .filter(|word| !word.is_empty())
        .collect();
    let statement_operation = SqlOperation::classify(words.first().copied().unwrap_or_default());

    words
        .windows(2)
        .enumerate()
        .filter(|(_, pair)| {
            TABLE_KEYWORDS
                .iter()
                .any(|keyword| pair[0].eq_ignore_ascii_case(keyword))
        })
        .map(|(position, pair)| TableAccess {
            table: normalize_table_name(pair[1]),
            operation: classify_keyword_target(pair[0], position, statement_operation),
            heuristic: true,
        })
        .collect()
}

fn classify_keyword_target(
    keyword: &str,
    position: usize,
    statement_operation: SqlOperation,
) -> SqlOperation {
    let is_statement_target = position <= 2 && statement_operation != SqlOperation::Select;

    if keyword.eq_ignore_ascii_case("JOIN") || !is_statement_target {
        return SqlOperation::Select;
    }

    statement_operation
}

fn normalize_table_name(name: &str) -> String {
    name.replace(['`', '"'], "").replace(HOLE, "*")
}

#[must_use]
pub fn merge_schema_sources(
    dump: Option<&SqlScript>,
    migrations: &[SqlScript],
    ef_core_tables: &[SchemaTable],
) -> MergedSchema {
    let mut dump_catalog = SchemaCatalog::new();
    let mut migration_catalog = SchemaCatalog::new();
    let mut unparsed_statements: Vec<String> = dump.map_or_else(Vec::new, |script| {
        dump_catalog.apply_script(script, SchemaTableSource::Dump)
    });

    for migration in &sort_migrations(migrations.to_vec()) {
        unparsed_statements
            .extend(migration_catalog.apply_script(migration, SchemaTableSource::Migration));
    }

    let mut tables_by_key: BTreeMap<String, SchemaTable> = ef_core_tables
        .iter()
        .map(|table| (table.name.to_ascii_lowercase(), table.clone()))
        .collect();

    tables_by_key.extend(migration_catalog.into_tables());
    tables_by_key.extend(dump_catalog.into_tables());

    MergedSchema {
        tables: tables_by_key.into_values().collect(),
        unparsed_statements,
    }
}

#[must_use]
pub fn sort_migrations(migrations: Vec<SqlScript>) -> Vec<SqlScript> {
    let mut sorted = migrations;

    sorted
        .sort_by_cached_key(|script| (parse_migration_version(&script.path), script.path.clone()));

    sorted
}

fn parse_migration_version(path: &str) -> Vec<u64> {
    let file_name = path.rsplit('/').next().unwrap_or(path);
    let version_text = file_name
        .split(MIGRATION_VERSION_SEPARATOR)
        .next()
        .unwrap_or_default()
        .trim_start_matches(['V', 'v']);

    version_text
        .split(|character: char| !character.is_ascii_digit())
        .map_while(|part| part.parse::<u64>().ok())
        .collect()
}
