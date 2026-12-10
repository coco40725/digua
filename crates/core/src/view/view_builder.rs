use crate::graph::CodeGraph;
use crate::schema::{ExternalCall, Snapshot};
use crate::trace::ImpactReport;
use crate::view::architecture::{
    ArchitectureView, DatabaseSources, build_architecture_view, build_system_map,
    map_member_changes,
};
use crate::view::review::{
    ReviewChange, ReviewView, UnitSources, build_review_units, merge_review_changes,
};
use crate::view::{
    Coverage, ReportExtensions, VIEW_DATA_VERSION, ViewData, ViewGraph, ViewKind, build_view_graph,
};

/// 從影響報告、兩份快照和補充資料組出 `ViewData`：圖、審查單元、系統架構與補充說明。
#[must_use]
pub fn build_view_data(
    report: &ImpactReport,
    (base, head): (&Snapshot, &Snapshot),
    extensions: ReportExtensions,
) -> ViewData {
    let base_graph = CodeGraph::new(base);
    let head_graph = CodeGraph::new(head);
    let graph = build_view_graph(
        report,
        (&base_graph, &head_graph),
        &extensions.external_calls,
        &extensions.change_reach,
    );
    let review = build_review(report, &graph, &extensions.external_calls);
    let architecture = build_architecture(
        report,
        (head, &head_graph),
        (&graph, &review.changes),
        &extensions,
    );

    ViewData {
        version: VIEW_DATA_VERSION,
        kind: ViewKind::Review,
        base: report.base.clone(),
        head: report.head.clone(),
        coverage: build_coverage(report),
        nodes: graph.nodes,
        edges: graph.edges,
        cards: graph.cards,
        changes: report.changes.clone(),
        tables: report.tables.clone(),
        review,
        architecture,
        feature: None,
        docs: extensions.docs,
        schema: extensions.schema,
        database_kinds: extensions.database_kinds,
        table_databases: extensions.table_databases,
        column_access: extensions.column_access,
        diffs: extensions.diffs,
        external_calls: extensions.external_calls,
        source_url: extensions.source_url,
    }
}

fn build_review(
    report: &ImpactReport,
    graph: &ViewGraph,
    external_calls: &[ExternalCall],
) -> ReviewView {
    let review_changes = merge_review_changes(&report.changes, graph);
    let sources = UnitSources {
        review_changes,
        external_calls: external_calls.to_vec(),
    };
    let units = build_review_units(report, graph, &sources);

    ReviewView {
        changes: sources.review_changes,
        units,
    }
}

fn build_architecture(
    report: &ImpactReport,
    (head, head_graph): (&Snapshot, &CodeGraph),
    (graph, review_changes): (&ViewGraph, &[ReviewChange]),
    extensions: &ReportExtensions,
) -> Option<ArchitectureView> {
    let system_map = build_system_map(
        head,
        &head_graph.linked_requests,
        &graph.edges,
        &extensions.traced_symbols,
    );

    if system_map.projects.is_empty() {
        return None;
    }

    let member_changes = map_member_changes(&system_map, head, review_changes);
    let database_sources = DatabaseSources {
        schema_tables: extensions
            .schema
            .iter()
            .map(|table| table.name.clone())
            .collect(),
        impact_tables: report.tables.clone(),
        column_access: extensions.column_access.clone(),
        table_databases: extensions.table_databases.clone(),
        database_kinds: extensions.database_kinds.clone(),
    };

    Some(ArchitectureView {
        member_changes,
        ..build_architecture_view(system_map, &database_sources)
    })
}

fn build_coverage(report: &ImpactReport) -> Coverage {
    Coverage {
        projects: report.projects.clone(),
        unresolved_count: report.unresolved_count,
        request_target_count: report.request_target_count,
        unmatched_request_targets: report.unmatched_request_targets.clone(),
        unreached: report.unreached.clone(),
        feature: None,
    }
}
