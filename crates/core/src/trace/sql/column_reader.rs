use std::ops::ControlFlow;

use sqlparser::ast::{
    AssignmentTarget, Expr, FromTable, Ident, ObjectName, Select, SelectItem,
    SelectItemQualifiedWildcardKind, Statement, TableFactor, TableObject, Visit, Visitor,
};

use crate::trace::sql::{
    ColumnUsage, HOLE, SqlOperation, is_application_table, normalize_table_name, parse_statements,
    rewrite_list_parameters, split_common_tables,
};

const ALL_COLUMNS: &str = "*";
const PARAMETER_PREFIXES: [char; 4] = ['@', ':', '$', '?'];

struct NamedTable {
    name: String,
    aliases: Vec<String>,
}

struct ColumnReference {
    qualifier: Option<String>,
    column: String,
}

struct WriteTarget {
    table: String,
    operation: SqlOperation,
    written_columns: Option<Vec<String>>,
}

#[derive(Default)]
struct ColumnReader {
    tables: Vec<NamedTable>,
    references: Vec<ColumnReference>,
}

impl Visitor for ColumnReader {
    type Break = ();

    fn pre_visit_table_factor(&mut self, table_factor: &TableFactor) -> ControlFlow<()> {
        if let TableFactor::Table { name, alias, .. } = table_factor {
            let alias_name = alias
                .as_ref()
                .map(|table_alias| table_alias.name.value.clone());

            self.add_table(&normalize_object_name(name), alias_name);
        }

        ControlFlow::Continue(())
    }

    fn pre_visit_select(&mut self, select: &Select) -> ControlFlow<()> {
        for item in &select.projection {
            self.add_wildcard(item);
        }

        ControlFlow::Continue(())
    }

    fn pre_visit_expr(&mut self, expr: &Expr) -> ControlFlow<()> {
        let reference = match expr {
            Expr::Identifier(identifier) => Some((None, identifier)),
            Expr::CompoundIdentifier(parts) => split_qualified(parts),
            _ => None,
        };

        if let Some((qualifier, column)) = reference
            && !column.value.starts_with(PARAMETER_PREFIXES)
        {
            self.references.push(ColumnReference {
                qualifier,
                column: column.value.clone(),
            });
        }

        ControlFlow::Continue(())
    }
}

impl ColumnReader {
    fn add_table(&mut self, name: &str, alias: Option<String>) {
        let position = self
            .tables
            .iter()
            .position(|table| table.name.eq_ignore_ascii_case(name));
        let table_index = position.unwrap_or_else(|| {
            self.tables.push(NamedTable {
                name: name.to_owned(),
                aliases: Vec::new(),
            });

            self.tables.len() - 1
        });

        self.tables[table_index].aliases.extend(alias);
    }

    fn add_wildcard(&mut self, item: &SelectItem) {
        let qualifier = match item {
            SelectItem::Wildcard(_) => None,
            SelectItem::QualifiedWildcard(SelectItemQualifiedWildcardKind::ObjectName(name), _) => {
                Some(normalize_object_name(name))
            }
            _ => return,
        };

        self.references.push(ColumnReference {
            qualifier,
            column: ALL_COLUMNS.to_owned(),
        });
    }

    fn find_table_index(&self, reference: &ColumnReference) -> Option<usize> {
        let Some(qualifier) = &reference.qualifier else {
            return (self.tables.len() == 1).then_some(0);
        };

        self.tables
            .iter()
            .position(|table| is_table_named(table, qualifier))
    }

    fn list_columns(&self, table_index: usize) -> Vec<String> {
        let columns = self
            .references
            .iter()
            .filter(|reference| self.find_table_index(reference) == Some(table_index))
            .map(|reference| reference.column.clone());

        deduplicate_columns(columns)
    }
}

#[must_use]
pub fn parse_column_usages(sql: &str) -> Vec<ColumnUsage> {
    let prepared = rewrite_list_parameters(sql);
    let Some(statements) = parse_statements(&prepared) else {
        return Vec::new();
    };

    statements
        .iter()
        .flat_map(collect_statement_usages)
        .filter(|usage| is_application_table(&usage.table))
        .collect()
}

fn collect_statement_usages(statement: &Statement) -> Vec<ColumnUsage> {
    let mut reader = ColumnReader::default();
    let (_, main_statement) = split_common_tables(statement);
    let write_target = find_write_target(main_statement);

    if let Some(target) = &write_target {
        reader.add_table(&target.table, None);
    }

    let _ = statement.visit(&mut reader);

    (0..reader.tables.len())
        .map(|table_index| build_usage(&reader, table_index, write_target.as_ref()))
        .collect()
}

fn build_usage(
    reader: &ColumnReader,
    table_index: usize,
    write_target: Option<&WriteTarget>,
) -> ColumnUsage {
    let table = reader.tables[table_index].name.clone();
    let target = write_target.filter(|target| target.table.eq_ignore_ascii_case(&table));
    let columns = match target.and_then(|target| target.written_columns.clone()) {
        Some(written_columns) => written_columns,
        None => reader.list_columns(table_index),
    };

    ColumnUsage {
        table,
        operation: target.map_or(SqlOperation::Select, |target| target.operation),
        columns,
    }
}

fn find_write_target(statement: &Statement) -> Option<WriteTarget> {
    match statement {
        Statement::Insert(insert) => {
            let TableObject::TableName(name) = &insert.table else {
                return None;
            };
            let written_columns = insert
                .columns
                .iter()
                .filter_map(read_last_identifier)
                .collect();

            Some(build_write_target(
                name,
                SqlOperation::Insert,
                Some(written_columns),
            ))
        }
        Statement::Update(update) => {
            let TableFactor::Table { name, .. } = &update.table.relation else {
                return None;
            };
            let written_columns = update
                .assignments
                .iter()
                .filter_map(|assignment| match &assignment.target {
                    AssignmentTarget::ColumnName(column) => read_last_identifier(column),
                    AssignmentTarget::Tuple(_) => None,
                })
                .collect();

            Some(build_write_target(
                name,
                SqlOperation::Update,
                Some(written_columns),
            ))
        }
        Statement::Delete(delete) => {
            let (FromTable::WithFromKeyword(tables) | FromTable::WithoutKeyword(tables)) =
                &delete.from;
            let TableFactor::Table { name, .. } = &tables.first()?.relation else {
                return None;
            };

            Some(build_write_target(name, SqlOperation::Delete, None))
        }
        _ => None,
    }
}

fn build_write_target(
    name: &ObjectName,
    operation: SqlOperation,
    written_columns: Option<Vec<String>>,
) -> WriteTarget {
    WriteTarget {
        table: normalize_object_name(name),
        operation,
        written_columns: written_columns.map(|columns| deduplicate_columns(columns.into_iter())),
    }
}

fn split_qualified(parts: &[Ident]) -> Option<(Option<String>, &Ident)> {
    let (column, qualifier_parts) = parts.split_last()?;
    let qualifier: Vec<&str> = qualifier_parts
        .iter()
        .map(|part| part.value.as_str())
        .collect();

    Some((Some(qualifier.join(".")), column))
}

fn is_table_named(table: &NamedTable, qualifier: &str) -> bool {
    let short_name = table.name.rsplit('.').next().unwrap_or(&table.name);

    table.name.eq_ignore_ascii_case(qualifier)
        || short_name.eq_ignore_ascii_case(qualifier)
        || table
            .aliases
            .iter()
            .any(|alias| alias.eq_ignore_ascii_case(qualifier))
}

fn read_last_identifier(name: &ObjectName) -> Option<String> {
    let last_part = name.0.last()?.to_string();

    (last_part != HOLE).then(|| normalize_table_name(&last_part))
}

fn normalize_object_name(name: &ObjectName) -> String {
    normalize_table_name(&name.to_string())
}

fn deduplicate_columns(columns: impl Iterator<Item = String>) -> Vec<String> {
    let mut unique_columns: Vec<String> = Vec::new();

    let named_columns = columns
        .filter(|column| column != HOLE)
        .map(|column| normalize_table_name(&column));

    for column in named_columns {
        if !unique_columns
            .iter()
            .any(|known| known.eq_ignore_ascii_case(&column))
        {
            unique_columns.push(column);
        }
    }

    unique_columns
}
