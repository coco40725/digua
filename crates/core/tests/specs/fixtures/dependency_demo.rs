use digua_core::schema::Snapshot;
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{DependencyLevel, DependencyMap};
use digua_core::view::{ReportInputs, build_view_data, compose_report_extensions};

pub const DEMO_HEAD_SNAPSHOT: &str =
    include_str!("../../../../../viewer/e2e/fixtures/head-snapshot.json");

pub fn build_demo_map() -> Option<DependencyMap> {
    let head: Snapshot = serde_json::from_str(DEMO_HEAD_SNAPSHOT).ok()?;
    let report = trace_impact(&head, &head);
    let extensions = compose_report_extensions(&head, &head, ReportInputs::default());
    let view = build_view_data(&report, (&head, &head), extensions);

    view.architecture
        .map(|architecture| architecture.dependencies)
}

pub fn describe_edges(level: &DependencyLevel) -> Vec<String> {
    level
        .edges
        .iter()
        .map(|edge| format!("{} > {} ({})", edge.from, edge.to, edge.count))
        .collect()
}
