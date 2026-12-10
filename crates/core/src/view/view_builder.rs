use crate::graph::CodeGraph;
use crate::schema::{ExternalCall, Snapshot};
use crate::trace::{ImpactReport, create_code_graphs};
use crate::view::architecture::{
    ARCHITECTURE_CONFIG_PATH, ArchitectureConfigCoverage, ArchitectureConfigFile, ArchitectureView,
    DatabaseSources, DependencyMap, build_architecture_view, build_dependency_map,
    build_system_map, list_unmatched_layers, map_member_changes,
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
    let architecture = build_architecture(
        report,
        (head, &head_graph),
        (&graph, &review.changes),
        &extensions,
    );

    let dependencies = architecture.as_ref().map(|view| &view.dependencies);
    let coverage = Coverage {
        architecture_config: describe_architecture_config(
            &extensions.architecture_config,
            dependencies,
        ),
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
    let dependencies = build_dependency_map(
        (head, &head_graph.linked_requests),
        (&graph.edges, &extensions.external_calls),
        &system_map,
        &extensions.architecture_config.layers(),
    );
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
        dependencies,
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
        architecture_config: None,
    }
}

fn describe_architecture_config(
    config_file: &ArchitectureConfigFile,
    dependencies: Option<&DependencyMap>,
) -> Option<ArchitectureConfigCoverage> {
    let empty_map = DependencyMap::default();
    let error = match config_file {
        ArchitectureConfigFile::Missing => return None,
        ArchitectureConfigFile::Parsed(_) => None,
        ArchitectureConfigFile::Invalid(message) => Some(message.clone()),
    };
    let unmatched_layers =
        list_unmatched_layers(dependencies.unwrap_or(&empty_map), &config_file.layers());

    Some(ArchitectureConfigCoverage {
        path: ARCHITECTURE_CONFIG_PATH.to_owned(),
        error,
        unmatched_layers,
    })
}
