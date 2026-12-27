use sqlparser::ast::{
    ColumnDef, ColumnOption, Expr, Ident, IndexColumn, ObjectName, TableConstraint,
};

use crate::schema::{SchemaColumn, SchemaForeignKey, SchemaIndex, SchemaTable};

pub const PRIMARY_INDEX_NAME: &str = "PRIMARY";

pub fn normalize_object_name(name: &ObjectName) -> String {
    name.to_string().replace(['`', '"', '[', ']'], "")
}

pub fn read_table_key(name: &ObjectName) -> String {
    normalize_object_name(name).to_ascii_lowercase()
}

pub fn read_column_key(name: &Ident) -> String {
    name.value.to_ascii_lowercase()
}

pub fn convert_column(column: &ColumnDef) -> SchemaColumn {
    let primary_key = is_primary_key_column(column);
    let not_null = column
        .options
        .iter()
        .any(|option| matches!(option.option, ColumnOption::NotNull));

    SchemaColumn {
        name: column.name.value.clone(),
        type_name: column.data_type.to_string().to_ascii_lowercase(),
        nullable: !(not_null || primary_key),
        primary_key,
    }
}

pub fn replace_column(table: &mut SchemaTable, old_name: &Ident, definition: &ColumnDef) {
    let Some(column) = table
        .columns
        .iter_mut()
        .find(|column| column.name.eq_ignore_ascii_case(&old_name.value))
    else {
        return;
    };
    let redefined = convert_column(definition);
    let primary_key = column.primary_key || redefined.primary_key;

    *column = SchemaColumn {
        nullable: redefined.nullable && !primary_key,
        primary_key,
        ..redefined
    };
}

pub fn replace_column_name(names: &mut [String], old_name: &Ident, new_name: &Ident) {
    for name in names {
        if name.eq_ignore_ascii_case(&old_name.value) {
            name.clone_from(&new_name.value);
        }
    }
}

pub fn is_primary_key_column(column: &ColumnDef) -> bool {
    column
        .options
        .iter()
        .any(|option| matches!(option.option, ColumnOption::PrimaryKey(_)))
}

pub fn convert_index_columns(index_columns: &[IndexColumn]) -> Vec<String> {
    index_columns
        .iter()
        .map(|index_column| match &index_column.column.expr {
            Expr::Identifier(identifier) => identifier.value.clone(),
            other => other.to_string(),
        })
        .collect()
}

pub fn apply_table_constraint(table: &mut SchemaTable, constraint: &TableConstraint) {
    match constraint {
        TableConstraint::PrimaryKey(primary_key) => {
            let name = describe_index_name(primary_key.name.as_ref(), PRIMARY_INDEX_NAME);

            mark_primary_key(table, &name, convert_index_columns(&primary_key.columns));
        }
        TableConstraint::Unique(unique) => {
            let columns = convert_index_columns(&unique.columns);
            let name = unique.index_name.as_ref().or(unique.name.as_ref());

            push_index(table, name, columns, true);
        }
        TableConstraint::Index(index) => {
            let columns = convert_index_columns(&index.columns);

            push_index(table, index.name.as_ref(), columns, false);
        }
        TableConstraint::ForeignKey(foreign_key) => table.foreign_keys.push(SchemaForeignKey {
            columns: list_identifiers(&foreign_key.columns),
            table: normalize_object_name(&foreign_key.foreign_table),
            references: list_identifiers(&foreign_key.referred_columns),
        }),
        _ => {}
    }
}

pub fn mark_primary_key(table: &mut SchemaTable, name: &str, columns: Vec<String>) {
    for column in &mut table.columns {
        if columns
            .iter()
            .any(|key_column| key_column.eq_ignore_ascii_case(&column.name))
        {
            column.primary_key = true;
            column.nullable = false;
        }
    }

    table.indexes.push(SchemaIndex {
        name: name.to_owned(),
        columns,
        unique: true,
    });
}

pub fn remove_index(table: &mut SchemaTable, name: &str) {
    if name.eq_ignore_ascii_case(PRIMARY_INDEX_NAME) {
        for column in &mut table.columns {
            column.primary_key = false;
        }
    }

    table
        .indexes
        .retain(|index| !index.name.eq_ignore_ascii_case(name));
}

fn push_index(table: &mut SchemaTable, name: Option<&Ident>, columns: Vec<String>, unique: bool) {
    let fallback_name = columns.join("_");

    table.indexes.push(SchemaIndex {
        name: describe_index_name(name, &fallback_name),
        columns,
        unique,
    });
}

fn describe_index_name(name: Option<&Ident>, fallback_name: &str) -> String {
    name.map_or_else(
        || fallback_name.to_owned(),
        |identifier| identifier.value.clone(),
    )
}

fn list_identifiers(identifiers: &[Ident]) -> Vec<String> {
    identifiers
        .iter()
        .map(|identifier| identifier.value.clone())
        .collect()
}
