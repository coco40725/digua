mod column_reader;
mod column_usage;
mod ddl_parts;
mod foreign_key_names;
mod keyword_scan;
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

use keyword_scan::collect_keyword_accesses;
use sqlparser::ast::{SetExpr, Statement, Visit, With, visit_relations};
use sqlparser::dialect::MySqlDialect;
use sqlparser::parser::Parser;

use crate::graph::TableAliases;
use crate::schema::{SchemaTable, SchemaTableSource, Snapshot};

pub(crate) const HOLE: &str = "__digua_hole__";
const HOLE_NAME: &str = "*";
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
    let accesses: BTreeSet<TableAccess> = match parse_statements(&prepared) {
        Some(statements) => statements
            .iter()
            .flat_map(collect_statement_accesses)
            .collect(),
        None => collect_keyword_accesses(&prepared).into_iter().collect(),
    };

    accesses
        .into_iter()
        .filter(|access| is_application_table(&access.table))
        .collect()
}

fn parse_statements(prepared: &str) -> Option<Vec<Statement>> {
    Parser::parse_sql(&MySqlDialect {}, prepared)
        .ok()
        .or_else(|| Parser::parse_sql(&MySqlDialect {}, &remove_standalone_holes(prepared)).ok())
}

fn remove_standalone_holes(sql: &str) -> String {
    let kept_words: Vec<&str> = sql
        .split_whitespace()
        .filter_map(|word| match word.strip_prefix(HOLE) {
            Some("" | ",") => None,
            Some(rest) if rest.starts_with(';') => Some(rest),
            _ => Some(word),
        })
        .collect();

    kept_words.join(" ")
}

/// 快照裡出現過的表名（SQL 碰到的、結構來源裡的）各自該用的寫法。
#[must_use]
pub fn collect_table_aliases(snapshots: &[&Snapshot]) -> TableAliases {
    let sql_names: Vec<String> = snapshots
        .iter()
        .flat_map(|snapshot| snapshot.db_access.iter())
        .flat_map(|access| parse_table_accesses(&access.sql))
        .map(|access| access.table)
        .collect();
    let schema_names = snapshots
        .iter()
        .flat_map(|snapshot| snapshot.schema_tables.iter())
        .map(|table| table.name.as_str());

    TableAliases::new(sql_names.iter().map(String::as_str).chain(schema_names))
}

/// 跟 `parse_table_accesses` 一樣，表名換成 `table_aliases` 裡該用的寫法。
#[must_use]
pub fn parse_aliased_accesses(sql: &str, table_aliases: &TableAliases) -> Vec<TableAccess> {
    let accesses: BTreeSet<TableAccess> = parse_table_accesses(sql)
        .into_iter()
        .map(|access| TableAccess {
            table: table_aliases.resolve(&access.table),
            ..access
        })
        .collect();

    accesses.into_iter().collect()
}

/// 跟 `parse_column_usages` 一樣，表名換成 `table_aliases` 裡該用的寫法。
#[must_use]
pub fn parse_aliased_column_usages(sql: &str, table_aliases: &TableAliases) -> Vec<ColumnUsage> {
    parse_column_usages(sql)
        .into_iter()
        .map(|usage| ColumnUsage {
            table: table_aliases.resolve(&usage.table),
            ..usage
        })
        .collect()
}

/// 兩個表名是不是同一張表：不分大小寫相同，或其中一個沒有 schema 前綴、跟另一個去掉前綴後相同。
#[must_use]
pub fn is_same_table_name(left: &str, right: &str) -> bool {
    let is_one_unqualified = !left.contains('.') || !right.contains('.');

    left.eq_ignore_ascii_case(right)
        || (is_one_unqualified && strip_schema(left).eq_ignore_ascii_case(strip_schema(right)))
}

fn strip_schema(table: &str) -> &str {
    table.rsplit_once('.').map_or(table, |(_, name)| name)
}

fn is_application_table(table: &str) -> bool {
    !is_system_table(table) && !table.split('.').any(|part| part == HOLE_NAME)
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
    let (common_tables, main_statement) = split_common_tables(statement);
    let common_accesses = common_tables
        .into_iter()
        .flat_map(list_relation_names)
        .map(|table| create_access(table, SqlOperation::Select));

    common_accesses
        .chain(collect_main_accesses(main_statement))
        .collect()
}

/// `WITH …` 後面接寫入時，把前面的 CTE 和真正寫入的那一句分開；其他語句整句都是後者。
fn split_common_tables(statement: &Statement) -> (Option<&With>, &Statement) {
    let Statement::Query(query) = statement else {
        return (None, statement);
    };

    match query.body.as_ref() {
        SetExpr::Insert(main_statement)
        | SetExpr::Update(main_statement)
        | SetExpr::Delete(main_statement) => (query.with.as_ref(), main_statement),
        _ => (None, statement),
    }
}

fn collect_main_accesses(statement: &Statement) -> Vec<TableAccess> {
    let statement_text = statement.to_string();
    let leading_keyword = statement_text.split_whitespace().next().unwrap_or_default();
    let operation = SqlOperation::classify(leading_keyword);

    list_relation_names(statement)
        .into_iter()
        .enumerate()
        .map(|(position, table)| match position {
            0 => create_access(table, operation),
            _ => create_access(table, SqlOperation::Select),
        })
        .collect()
}

fn list_relation_names(node: &impl Visit) -> Vec<String> {
    let mut names: Vec<String> = Vec::new();

    let _ = visit_relations(node, |relation| {
        let relation_name = relation.to_string();

        names.push(normalize_table_name(&relation_name));

        ControlFlow::<()>::Continue(())
    });

    names
}

fn create_access(table: String, operation: SqlOperation) -> TableAccess {
    TableAccess {
        table,
        operation,
        heuristic: false,
    }
}

fn normalize_table_name(name: &str) -> String {
    name.replace(['`', '"'], "").replace(HOLE, HOLE_NAME)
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
