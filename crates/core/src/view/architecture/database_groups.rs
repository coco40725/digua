use std::collections::{BTreeMap, BTreeSet};

use crate::trace::sql::SqlOperation;
use crate::view::architecture::system_classes::list_system_classes;
use crate::view::architecture::{DatabaseGroup, DatabaseSources, DatabaseTable, SystemMap};

const UNKNOWN_KIND: &str = "unknown";
const TABLE_TARGET_PREFIX: &str = "table:";
const PROVIDER_ORDER: [&str; 5] = ["mysql", "postgresql", "sql-server", "sqlite", "oracle"];

#[must_use]
pub fn build_database_groups(map: &SystemMap, sources: &DatabaseSources) -> Vec<DatabaseGroup> {
    let operations_by_table = map_table_operations(sources);
    let mut groups: Vec<DatabaseGroup> = Vec::new();

    for name in list_table_names(map, sources) {
        let kind = sources
            .table_databases
            .get(&name)
            .map_or(UNKNOWN_KIND, String::as_str);
        let table = DatabaseTable {
            operations: operations_by_table.get(&name).cloned().unwrap_or_default(),
            name,
        };

        add_table(&mut groups, kind, table);
    }

    groups.sort_by_key(|group| measure_kind_rank(&group.kind, &sources.database_kinds));

    groups
}

fn add_table(groups: &mut Vec<DatabaseGroup>, kind: &str, table: DatabaseTable) {
    match groups.iter_mut().find(|group| group.kind == kind) {
        Some(group) => group.tables.push(table),
        None => groups.push(DatabaseGroup {
            kind: kind.to_owned(),
            tables: vec![table],
        }),
    }
}

fn list_table_names(map: &SystemMap, sources: &DatabaseSources) -> Vec<String> {
    let impact_names = sources
        .impact_tables
        .iter()
        .map(|table| table.table.as_str());
    let used_names = list_system_classes(map)
        .flat_map(|class| class.uses.iter())
        .filter_map(|system_use| system_use.target.strip_prefix(TABLE_TARGET_PREFIX));
    let mut other_names: Vec<&str> = impact_names
        .chain(used_names)
        .filter(|name| {
            !sources
                .schema_tables
                .iter()
                .any(|schema_name| schema_name == name)
        })
        .collect();
    let mut seen_names: BTreeSet<&str> = BTreeSet::new();

    other_names.sort_unstable();

    sources
        .schema_tables
        .iter()
        .map(String::as_str)
        .chain(other_names)
        .filter(|name| seen_names.insert(name))
        .map(str::to_owned)
        .collect()
}

fn map_table_operations(sources: &DatabaseSources) -> BTreeMap<String, Vec<SqlOperation>> {
    let impact_operations = sources.impact_tables.iter().flat_map(|table| {
        table
            .operations
            .iter()
            .map(|operation| (table.table.as_str(), *operation))
    });
    let column_operations = sources
        .column_access
        .iter()
        .map(|access| (access.table.as_str(), access.operation));
    let mut operations_by_table: BTreeMap<String, BTreeSet<SqlOperation>> = BTreeMap::new();

    for (table, operation) in impact_operations.chain(column_operations) {
        operations_by_table
            .entry(table.to_owned())
            .or_default()
            .insert(operation);
    }

    operations_by_table
        .into_iter()
        .map(|(table, operations)| (table, operations.into_iter().collect()))
        .collect()
}

fn measure_kind_rank(kind: &str, database_kinds: &[String]) -> usize {
    if let Some(provider_rank) = database_kinds.iter().position(|known| known == kind) {
        return provider_rank;
    }

    if kind == UNKNOWN_KIND {
        return usize::MAX;
    }

    PROVIDER_ORDER
        .iter()
        .position(|provider| *provider == kind)
        .map_or(PROVIDER_ORDER.len() - 1, |position| {
            PROVIDER_ORDER.len() + position
        })
}
