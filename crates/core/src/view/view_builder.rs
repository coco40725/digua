use crate::graph::CodeGraph;
use crate::schema::{ExternalCall, Snapshot};
use crate::trace::{ImpactReport, create_code_graphs};
use crate::view::architecture::{
    ArchitectureView, build_architecture_view, build_call_map, build_dependency_map,
    build_system_map, map_member_changes,
};
use crate::view::review::{
    ReviewChange, ReviewView, UnitSources, build_review_units, merge_review_changes,
};
use crate::view::{
    Coverage, ReportExtensions, VIEW_DATA_VERSION, ViewData, ViewGraph, build_view_graph,
};

/// 從影響報告、兩份快照和補充資料組出 `ViewData`：圖、審查單元、系統架構與補充說明。
#[must_use]
pub fn build_view_data(
    report: &ImpactReport,
    (base, head): (&Snapshot, &Snapshot),
    extensions: ReportExtensions,
) -> ViewData {
    let (base_graph, head_graph) = create_code_graphs(base, head);
    let graph = build_view_graph(
        report,
        (&base_graph, &head_graph),
        &extensions.external_calls,
        &extensions.change_reach,
    );
    let review = build_review(report, &graph, &extensions.external_calls);
    let architecture =
        build_architecture((head, &head_graph), (&graph, &review.changes), &extensions);

    let coverage = Coverage {
        guard_sources: extensions.guard_sources,
        complexity_rules: extensions.complexity_rules,
        unused_import_rules: extensions.unused_import_rules,
        ..build_coverage(report)
    };

    ViewData {
        version: VIEW_DATA_VERSION,
        base: report.base.clone(),
        head: report.head.clone(),
        coverage,
        nodes: graph.nodes,
        edges: graph.edges,
        cards: graph.cards,
        changes: report.changes.clone(),
        tables: report.tables.clone(),
        review,
        architecture,
        docs: extensions.docs,
        schema: extensions.schema,
        database_kinds: extensions.database_kinds,
        table_databases: extensions.table_databases,
        column_access: extensions.column_access,
        diffs: extensions.diffs,
        external_calls: extensions.external_calls,
        source_url: extensions.source_url,
        dispatches: head.dispatches.clone(),
        channel_touches: head.channel_touches.clone(),
        test_cases: head.test_cases.clone(),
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

    let call_map = build_call_map(head, head_graph, &graph.edges);
    let member_changes = map_member_changes(&system_map, head, review_changes);
    let mut dependencies = build_dependency_map(
        (head, &head_graph.linked_requests),
        (&graph.edges, &extensions.external_calls),
        &system_map,
    );

    dependencies.skipped_test_classes += extensions.test_classes.len();

    Some(ArchitectureView {
        member_changes,
        dependencies,
        ..build_architecture_view(
            system_map,
            &call_map,
            (&extensions.test_classes, &extensions.rendered_classes),
        )
    })
}

fn build_coverage(report: &ImpactReport) -> Coverage {
    Coverage {
        projects: report.projects.clone(),
        unresolved_count: report.unresolved_count,
        request_target_count: report.request_target_count,
        unmatched_request_targets: report.unmatched_request_targets.clone(),
        unreached: report.unreached.clone(),
        guard_sources: Vec::new(),
        complexity_rules: Vec::new(),
        unused_import_rules: Vec::new(),
    }
}
