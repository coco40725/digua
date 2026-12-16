pub mod architecture;
pub mod feature;
pub mod review;

mod card_identity;
mod card_kind;
mod column_access;
mod coverage;
mod extension_block;
mod graph_builder;
mod member_names;
mod node_sql;
mod report_extensions;
mod report_inputs;
mod sql_only_tables;
mod text_order;
mod unplaced_db_sets;
mod view_builder;
mod view_card;
mod view_data;
mod view_edge;
mod view_edge_kind;
mod view_graph;
mod view_node;
mod view_region;

pub use card_identity::{
    CardIdentity, compute_csharp_class_key, split_csharp_id, strip_csharp_head,
};
pub use card_kind::CardKind;
pub use column_access::ColumnAccess;
pub use coverage::Coverage;
pub use extension_block::{
    find_extension_member, remove_extension_segments, strip_extension_block,
};
pub use graph_builder::{ChangeReach, build_view_graph, classify_region};
pub use member_names::{format_member_name, format_symbol_name};
pub use node_sql::NodeSql;
pub use report_extensions::ReportExtensions;
pub use report_inputs::ReportInputs;
pub use text_order::compare_text;
pub use unplaced_db_sets::list_unplaced_db_set_edges;
pub use view_builder::build_view_data;
pub use view_card::ViewCard;
pub use view_data::{VIEW_DATA_VERSION, ViewData};
pub use view_edge::ViewEdge;
pub use view_edge_kind::ViewEdgeKind;
pub use view_graph::ViewGraph;
pub use view_node::ViewNode;
pub use view_region::ViewRegion;

use std::collections::{BTreeMap, BTreeSet};

use crate::compare::{compute_change_reach, slice_symbol_diffs};
use crate::graph::TableAliases;
use crate::link::{LinkedRequests, is_same_http_call, link_requests};
use crate::schema::{ExternalCall, OutboundRequest, SchemaTable, Snapshot, SymbolDoc};
use crate::trace::sql::{
    collect_table_aliases, parse_aliased_accesses, parse_aliased_column_usages,
};
use crate::view::sql_only_tables::list_sql_only_tables;

#[must_use]
pub fn compose_report_extensions(
    base: &Snapshot,
    head: &Snapshot,
    inputs: ReportInputs,
) -> ReportExtensions {
    let linked_requests = link_requests(head);
    let external_calls = collect_external_calls(head, &linked_requests);
    let table_aliases = collect_table_aliases(&[base, head]);
    let column_access = collect_column_accesses(head, &table_aliases);
    let sql_only_tables = list_sql_only_tables(
        head,
        (&inputs.schema_tables, &table_aliases),
        &column_access,
    );
    let table_databases = collect_table_databases(head, &inputs.schema_tables, &table_aliases);

    ReportExtensions {
        docs: collect_docs(base, head),
        table_databases,
        schema: [inputs.schema_tables, sql_only_tables].concat(),
        database_kinds: collect_database_kinds(head),
        column_access,
        diffs: slice_symbol_diffs(base, head, &inputs.repository_diff),
        change_reach: compute_change_reach(base, head, &inputs.repository_diff),
        external_calls,
        source_url: inputs.source_url,
        traced_symbols: inputs.traced_symbols,
        guard_sources: inputs.guard_sources,
        complexity_rules: inputs.complexity_rules,
        unused_import_rules: inputs.unused_import_rules,
        test_classes: inputs.test_classes,
        rendered_classes: inputs.rendered_classes,
    }
}

fn collect_docs(base: &Snapshot, head: &Snapshot) -> BTreeMap<String, SymbolDoc> {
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
    table_aliases: &TableAliases,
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

        for table_access in parse_aliased_accesses(&access.sql, table_aliases) {
            table_databases.insert(table_access.table, database.clone());
        }
    }

    table_databases
}

fn collect_column_accesses(head: &Snapshot, table_aliases: &TableAliases) -> Vec<ColumnAccess> {
    let mut column_accesses: Vec<ColumnAccess> = Vec::new();

    for access in &head.db_access {
        let usages = parse_aliased_column_usages(&access.sql, table_aliases);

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
