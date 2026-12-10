use std::collections::BTreeMap;

use sqlparser::ast::{AlterTableOperation, CreateIndex, CreateTable, ObjectType, Statement};
use sqlparser::dialect::{Dialect, MySqlDialect, PostgreSqlDialect};
use sqlparser::parser::Parser;
use sqlparser::tokenizer::{Token, Tokenizer};

use crate::schema::{SchemaIndex, SchemaTable, SchemaTableSource};
use crate::trace::sql::SqlScript;
use crate::trace::sql::ddl_parts::{
    PRIMARY_INDEX_NAME, apply_table_constraint, convert_column, convert_index_columns,
    is_primary_key_column, mark_primary_key, normalize_object_name, read_column_key,
    read_table_key,
};

const UNPARSED_PREVIEW_LENGTH: usize = 80;

/// 依序套用 DDL 之後得到的資料表；key 是小寫的表名。
#[derive(Debug, Clone, Default)]
pub struct SchemaCatalog {
    tables_by_key: BTreeMap<String, SchemaTable>,
}

impl SchemaCatalog {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn apply_script(&mut self, script: &SqlScript, source: SchemaTableSource) -> Vec<String> {
        let mut unparsed_statements: Vec<String> = Vec::new();

        for statement_text in split_statements(&script.text) {
            match parse_statements(&statement_text) {
                Some(statements) => self.apply_statements(&statements, source, &script.path),
                None => unparsed_statements.push(describe_unparsed(&script.path, &statement_text)),
            }
        }

        unparsed_statements
    }

    #[must_use]
    pub fn into_tables(self) -> BTreeMap<String, SchemaTable> {
        self.tables_by_key
    }

    fn apply_statements(
        &mut self,
        statements: &[Statement],
        source: SchemaTableSource,
        path: &str,
    ) {
        for statement in statements {
            self.apply_statement(statement, source, path);
        }
    }

    fn apply_statement(&mut self, statement: &Statement, source: SchemaTableSource, path: &str) {
        match statement {
            Statement::CreateTable(create_table) => self.create_table(create_table, source, path),
            Statement::CreateIndex(create_index) => self.create_index(create_index),
            Statement::AlterTable(alter_table) => {
                let table_key = read_table_key(&alter_table.name);

                alter_table
                    .operations
                    .iter()
                    .for_each(|operation| self.apply_alter_operation(&table_key, operation));
            }
            Statement::Drop {
                object_type: ObjectType::Table,
                names,
                ..
            } => names.iter().for_each(|name| {
                self.tables_by_key.remove(&read_table_key(name));
            }),
            _ => {}
        }
    }

    fn create_table(&mut self, create_table: &CreateTable, source: SchemaTableSource, path: &str) {
        let mut table = SchemaTable {
            name: normalize_object_name(&create_table.name),
            source,
            source_path: path.to_owned(),
            columns: create_table.columns.iter().map(convert_column).collect(),
            indexes: Vec::new(),
            foreign_keys: Vec::new(),
        };
        let primary_key_columns: Vec<String> = create_table
            .columns
            .iter()
            .filter(|column| is_primary_key_column(column))
            .map(|column| column.name.value.clone())
            .collect();

        if !primary_key_columns.is_empty() {
            mark_primary_key(&mut table, PRIMARY_INDEX_NAME, primary_key_columns);
        }

        for constraint in &create_table.constraints {
            apply_table_constraint(&mut table, constraint);
        }

        self.tables_by_key
            .insert(read_table_key(&create_table.name), table);
    }

    fn create_index(&mut self, create_index: &CreateIndex) {
        let Some(table) = self
            .tables_by_key
            .get_mut(&read_table_key(&create_index.table_name))
        else {
            return;
        };
        let columns = convert_index_columns(&create_index.columns);
        let name = create_index
            .name
            .as_ref()
            .map_or_else(|| columns.join("_"), normalize_object_name);

        table.indexes.push(SchemaIndex {
            name,
            columns,
            unique: create_index.unique,
        });
    }

    fn apply_alter_operation(&mut self, table_key: &str, operation: &AlterTableOperation) {
        let Some(table) = self.tables_by_key.get_mut(table_key) else {
            return;
        };

        match operation {
            AlterTableOperation::AddColumn { column_def, .. } => {
                table.columns.push(convert_column(column_def));
            }
            AlterTableOperation::AddConstraint { constraint, .. } => {
                apply_table_constraint(table, constraint);
            }
            AlterTableOperation::DropColumn { column_names, .. } => {
                let dropped_keys: Vec<String> = column_names.iter().map(read_column_key).collect();

                table
                    .columns
                    .retain(|column| !dropped_keys.contains(&column.name.to_ascii_lowercase()));
            }
            _ => {}
        }
    }
}

fn split_statements(script_text: &str) -> Vec<String> {
    let Ok(tokens) = Tokenizer::new(&MySqlDialect {}, script_text).tokenize() else {
        return vec![script_text.to_owned()];
    };

    tokens
        .split(|token| *token == Token::SemiColon)
        .filter(|statement_tokens| statement_tokens.iter().any(is_meaningful_token))
        .map(|statement_tokens| {
            statement_tokens
                .iter()
                .map(ToString::to_string)
                .collect::<String>()
        })
        .collect()
}

fn is_meaningful_token(token: &Token) -> bool {
    !matches!(token, Token::Whitespace(_) | Token::EOF)
}

fn parse_statements(statement_text: &str) -> Option<Vec<Statement>> {
    let dialects: [&dyn Dialect; 2] = [&MySqlDialect {}, &PostgreSqlDialect {}];

    dialects
        .iter()
        .find_map(|dialect| Parser::parse_sql(*dialect, statement_text).ok())
}

fn describe_unparsed(path: &str, statement_text: &str) -> String {
    let preview: String = statement_text
        .split_whitespace()
        .collect::<Vec<&str>>()
        .join(" ")
        .chars()
        .take(UNPARSED_PREVIEW_LENGTH)
        .collect();

    format!("{path}: {preview}")
}
