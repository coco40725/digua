mod change_reach;
mod column_access;
mod diff_slicer;
mod member_placement;
mod project_lookup;
mod report_extensions;
mod report_inputs;
mod system_class;
mod system_entrypoint;
mod system_graph;
mod system_link;
mod system_map;
mod system_map_builder;
mod system_member_ref;
mod system_module;
mod system_project;
mod system_region;
mod system_use;
mod system_use_kind;

pub use column_access::ColumnAccess;
pub use report_extensions::ReportExtensions;
pub use report_inputs::ReportInputs;
pub use system_class::SystemClass;
pub use system_entrypoint::SystemEntrypoint;
pub use system_link::SystemLink;
pub use system_map::SystemMap;
pub use system_member_ref::SystemMemberRef;
pub use system_module::SystemModule;
pub use system_project::SystemProject;
pub use system_region::SystemRegion;
pub use system_use::SystemUse;
pub use system_use_kind::SystemUseKind;

use std::collections::{BTreeMap, BTreeSet};

use crate::link::{LinkedRequests, is_same_http_call, link_requests};
use crate::schema::{ExternalCall, OutboundRequest, SchemaTable, Snapshot, SymbolDoc};
use crate::sql::{parse_column_usages, parse_table_accesses};
use change_reach::compute_change_reach;
use diff_slicer::slice_symbol_diffs;
use member_placement::MemberPlacement;
use project_lookup::ProjectLookup;
use system_graph::SystemGraph;
use system_map_builder::build_system_map;

#[must_use]
pub fn compose_report_extensions(
    base: &Snapshot,
    head: &Snapshot,
    inputs: ReportInputs,
) -> ReportExtensions {
    let linked_requests = link_requests(head);
    let external_calls = collect_external_calls(head, &linked_requests);
    let system_map = build_system_map(
        head,
        &linked_requests,
        &external_calls,
        &inputs.traced_symbols,
    );

    ReportExtensions {
        docs: collect_docs(base, head, &inputs.traced_symbols),
        table_databases: collect_table_databases(head, &inputs.schema_tables),
        schema: inputs.schema_tables,
        database_kinds: collect_database_kinds(head),
        column_access: collect_column_accesses(head),
        diffs: slice_symbol_diffs(base, head, &inputs.repository_diff),
        change_reach: compute_change_reach(base, head, &inputs.repository_diff),
        external_calls,
        source_url: inputs.source_url,
        system_map: (!system_map.projects.is_empty()).then_some(system_map),
    }
}

fn collect_docs(
    base: &Snapshot,
    head: &Snapshot,
    traced_symbols: &BTreeSet<String>,
) -> BTreeMap<String, SymbolDoc> {
    let head_ids: BTreeSet<&str> = head
        .symbols
        .iter()
        .map(|symbol| symbol.id.as_str())
        .collect();
    let removed_symbols = base
        .symbols
        .iter()
        .filter(|symbol| !head_ids.contains(symbol.id.as_str()));

    head.symbols
        .iter()
        .chain(removed_symbols)
        .filter(|symbol| traced_symbols.contains(&symbol.id))
        .filter_map(|symbol| Some((symbol.id.clone(), symbol.doc.clone()?)))
        .collect()
}

fn collect_database_kinds(head: &Snapshot) -> Vec<String> {
    let database_kinds: BTreeSet<&String> = head.database_kinds.iter().collect();

    database_kinds.into_iter().cloned().collect()
}

fn collect_table_databases(
    head: &Snapshot,
    schema_tables: &[SchemaTable],
) -> BTreeMap<String, String> {
    let mut table_databases: BTreeMap<String, String> = BTreeMap::new();
    let database_kinds = collect_database_kinds(head);

    if let [only_kind] = database_kinds.as_slice() {
        for table in schema_tables {
            table_databases.insert(table.name.clone(), only_kind.clone());
        }
    }

    for access in &head.db_access {
        let Some(database) = &access.database else {
            continue;
        };

        for table_access in parse_table_accesses(&access.sql) {
            table_databases.insert(table_access.table, database.clone());
        }
    }

    table_databases
}

fn collect_column_accesses(head: &Snapshot) -> Vec<ColumnAccess> {
    let mut column_accesses: Vec<ColumnAccess> = Vec::new();

    for access in &head.db_access {
        let usages = parse_column_usages(&access.sql);

        column_accesses.extend(usages.into_iter().map(|usage| ColumnAccess {
            from: access.from.clone(),
            table: usage.table,
            operation: usage.operation,
            columns: usage.columns,
            sql: access.sql.clone(),
        }));
    }

    column_accesses.dedup();

    column_accesses
}

fn collect_external_calls(head: &Snapshot, linked_requests: &LinkedRequests) -> Vec<ExternalCall> {
    head.external_calls
        .iter()
        .filter(|call| !is_linked_backend_call(call, &linked_requests.matched_requests))
        .cloned()
        .collect()
}

fn is_linked_backend_call(call: &ExternalCall, matched_requests: &[OutboundRequest]) -> bool {
    matched_requests
        .iter()
        .any(|request| is_same_http_call(request, call))
}
