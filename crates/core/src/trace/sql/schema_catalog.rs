use std::collections::BTreeMap;

use sqlparser::ast::{
    AlterTableOperation, ColumnDef, ColumnOption, ColumnOptionDef, CreateIndex, CreateTable,
    DataType, Ident, ObjectName, ObjectType, Statement,
};
use sqlparser::dialect::{Dialect, MySqlDialect, PostgreSqlDialect};
use sqlparser::keywords::Keyword;
use sqlparser::parser::Parser;
use sqlparser::tokenizer::{Token, Tokenizer};

use crate::schema::{SchemaIndex, SchemaTable, SchemaTableSource};
use crate::trace::sql::SqlScript;
use crate::trace::sql::ddl_parts::{
    PRIMARY_INDEX_NAME, apply_table_constraint, convert_column, convert_index_columns,
    find_broken_keys, is_primary_key_column, mark_primary_key, normalize_object_name,
    read_column_key, read_table_key, remove_columns, remove_index, remove_positions,
    replace_column, replace_column_name,
};

use crate::trace::sql::foreign_key_names::ForeignKeyNames;

const UNPARSED_PREVIEW_LENGTH: usize = 80;

/// 依序套用 DDL 之後得到的資料表；key 是小寫的表名。
#[derive(Debug, Clone, Default)]
pub struct SchemaCatalog {
    tables_by_key: BTreeMap<String, SchemaTable>,
    foreign_key_names: ForeignKeyNames,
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
            Statement::Drop {
                object_type: ObjectType::Index,
                names,
                table,
                ..
            } => names
                .iter()
                .for_each(|name| self.remove_named_index(table.as_ref(), name)),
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

        let table_key = read_table_key(&create_table.name);

        self.foreign_key_names
            .replace_table(&table_key, &create_table.constraints);
        self.tables_by_key.insert(table_key, table);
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
        if let AlterTableOperation::ChangeColumn {
            old_name, new_name, ..
        } = operation
        {
            self.replace_key_columns(table_key, old_name, new_name);
        }

        self.remove_dropped_key(table_key, operation);

        let Some(table) = self.tables_by_key.get_mut(table_key) else {
            return;
        };

        match operation {
            AlterTableOperation::AddColumn { column_def, .. } => {
                table.columns.push(convert_column(column_def));
            }
            AlterTableOperation::AddConstraint { constraint, .. } => {
                apply_table_constraint(table, constraint);
                self.foreign_key_names
                    .record_constraint(table_key, constraint);
            }
            AlterTableOperation::DropColumn { column_names, .. } => {
                let dropped_keys: Vec<String> = column_names.iter().map(read_column_key).collect();

                remove_columns(table, &dropped_keys);
                self.remove_column_references(table_key, &dropped_keys);
            }
            AlterTableOperation::ModifyColumn {
                col_name,
                data_type,
                options,
                ..
            } => replace_column(
                table,
                col_name,
                &create_definition(col_name, data_type, options),
            ),
            AlterTableOperation::ChangeColumn {
                old_name,
                new_name,
                data_type,
                options,
                ..
            } => replace_column(
                table,
                old_name,
                &create_definition(new_name, data_type, options),
            ),
            _ => {}
        }
    }

    fn remove_column_references(&mut self, table_key: &str, dropped_keys: &[String]) {
        for (owner_key, table) in &mut self.tables_by_key {
            let broken_positions = find_broken_keys((owner_key, table), (table_key, dropped_keys));

            self.foreign_key_names
                .remove_positions(owner_key, &broken_positions);
            remove_positions(&mut table.foreign_keys, &broken_positions);
        }
    }

    fn remove_dropped_key(&mut self, table_key: &str, operation: &AlterTableOperation) {
        match operation {
            AlterTableOperation::DropForeignKey { name, .. } => {
                self.remove_foreign_key(table_key, name);
            }
            AlterTableOperation::DropConstraint { name, .. } => {
                self.remove_constraint(table_key, name);
            }
            AlterTableOperation::DropIndex { name } => {
                self.remove_table_index(table_key, &name.value);
            }
            AlterTableOperation::DropPrimaryKey { .. } => {
                self.remove_table_index(table_key, PRIMARY_INDEX_NAME);
            }
            _ => {}
        }
    }

    fn remove_constraint(&mut self, table_key: &str, name: &Ident) {
        if !self.remove_foreign_key(table_key, name) {
            self.remove_table_index(table_key, &name.value);
        }
    }

    fn remove_foreign_key(&mut self, table_key: &str, name: &Ident) -> bool {
        let Some(table) = self.tables_by_key.get_mut(table_key) else {
            return false;
        };
        let Some(position) = self.foreign_key_names.remove_name(table_key, name) else {
            return false;
        };

        table.foreign_keys.remove(position);

        true
    }

    fn remove_table_index(&mut self, table_key: &str, index_name: &str) {
        if let Some(table) = self.tables_by_key.get_mut(table_key) {
            remove_index(table, index_name);
        }
    }

    fn remove_named_index(&mut self, table_name: Option<&ObjectName>, index_name: &ObjectName) {
        let index_name = normalize_object_name(index_name);
        let table_key = table_name.map(read_table_key);

        self.tables_by_key
            .iter_mut()
            .filter(|(key, _)| table_key.as_ref().is_none_or(|wanted| wanted == *key))
            .for_each(|(_, table)| remove_index(table, &index_name));
    }

    fn replace_key_columns(&mut self, table_key: &str, old_name: &Ident, new_name: &Ident) {
        if let Some(table) = self.tables_by_key.get_mut(table_key) {
            let index_columns = table.indexes.iter_mut().map(|index| &mut index.columns);
            let key_columns = table.foreign_keys.iter_mut().map(|key| &mut key.columns);

            index_columns
                .chain(key_columns)
                .for_each(|columns| replace_column_name(columns, old_name, new_name));
        }

        self.tables_by_key
            .values_mut()
            .flat_map(|table| &mut table.foreign_keys)
            .filter(|key| key.table.eq_ignore_ascii_case(table_key))
            .for_each(|key| replace_column_name(&mut key.references, old_name, new_name));
    }
}

fn create_definition(name: &Ident, data_type: &DataType, options: &[ColumnOption]) -> ColumnDef {
    let options = options
        .iter()
        .map(|option| ColumnOptionDef {
            name: None,
            option: option.clone(),
        })
        .collect();

    ColumnDef {
        name: name.clone(),
        data_type: data_type.clone(),
        options,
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
            let mut follows_drop = false;

            statement_tokens
                .iter()
                .map(|token| format_statement_token(token, &mut follows_drop))
                .collect::<String>()
        })
        .collect()
}

fn format_statement_token(token: &Token, follows_drop: &mut bool) -> String {
    let is_keyword = |keyword: Keyword| matches!(token, Token::Word(word) if word.keyword == keyword && word.quote_style.is_none());

    if *follows_drop && is_keyword(Keyword::KEY) {
        *follows_drop = false;

        return "INDEX".to_owned();
    }

    if is_meaningful_token(token) {
        *follows_drop = is_keyword(Keyword::DROP);
    }

    token.to_string()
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
