use std::collections::BTreeMap;

use sqlparser::ast::{Ident, TableConstraint};

use crate::trace::sql::ddl_parts::remove_positions;

/// 每張表的外鍵名稱，順序跟 `SchemaTable::foreign_keys` 一樣。
#[derive(Debug, Clone, Default)]
pub struct ForeignKeyNames {
    names_by_table: BTreeMap<String, Vec<String>>,
}

impl ForeignKeyNames {
    pub fn replace_table(&mut self, table_key: &str, constraints: &[TableConstraint]) {
        self.names_by_table.remove(table_key);

        for constraint in constraints {
            self.record_constraint(table_key, constraint);
        }
    }

    pub fn record_constraint(&mut self, table_key: &str, constraint: &TableConstraint) {
        let TableConstraint::ForeignKey(foreign_key) = constraint else {
            return;
        };
        let names = self.names_by_table.entry(table_key.to_owned()).or_default();
        let name = foreign_key.name.as_ref().map_or_else(
            || describe_generated_name(table_key, names),
            |name| name.value.to_ascii_lowercase(),
        );

        names.push(name);
    }

    pub fn remove_positions(&mut self, table_key: &str, positions: &[usize]) {
        if let Some(names) = self.names_by_table.get_mut(table_key) {
            remove_positions(names, positions);
        }
    }

    pub fn remove_name(&mut self, table_key: &str, name: &Ident) -> Option<usize> {
        let names = self.names_by_table.get_mut(table_key)?;
        let position = names
            .iter()
            .position(|known_name| known_name.eq_ignore_ascii_case(&name.value))?;

        names.remove(position);

        Some(position)
    }
}

fn describe_generated_name(table_key: &str, names: &[String]) -> String {
    let table_name = table_key.rsplit('.').next().unwrap_or(table_key);
    let prefix = format!("{table_name}_ibfk_");
    let last_number = names
        .iter()
        .filter_map(|name| name.strip_prefix(&prefix)?.parse::<usize>().ok())
        .max()
        .unwrap_or_default();

    format!("{prefix}{}", last_number + 1)
}
