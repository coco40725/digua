use digua_core::schema::{EdgeKind, ProjectEntry, ProjectStatus, Snapshot, Symbol};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{DependencyLevel, DependencyMap};
use digua_core::view::{ReportInputs, build_view_data, compose_report_extensions};

use crate::support::{build_edge, build_snapshot, build_symbol};

pub fn build_frontend_symbol(id: &str) -> Symbol {
    let mut symbol = build_symbol(id, "same");
    let file_id = id.rsplit_once(':').map_or(id, |(file_id, _)| file_id);

    file_id
        .trim_start_matches("ts:")
        .clone_into(&mut symbol.location.path);

    symbol
}

pub fn build_frontend(edges: &[(&str, &str)]) -> Snapshot {
    let symbol_ids: std::collections::BTreeSet<&str> =
        edges.iter().flat_map(|(from, to)| [*from, *to]).collect();
    let symbols = symbol_ids.into_iter().map(build_frontend_symbol).collect();
    let code_edges = edges
        .iter()
        .map(|(from, to)| build_edge(from, to, EdgeKind::Calls))
        .collect();
    let mut snapshot = build_snapshot(symbols, code_edges);

    snapshot.projects = vec![ProjectEntry {
        path: "web/tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    snapshot
}

pub fn build_map(edges: &[(&str, &str)]) -> DependencyMap {
    let snapshot = build_frontend(edges);
    let report = trace_impact(&snapshot, &snapshot);
    let extensions = compose_report_extensions(&snapshot, &snapshot, ReportInputs::default());
    let view = build_view_data(&report, (&snapshot, &snapshot), extensions);

    view.architecture
        .map_or_default(|architecture| architecture.dependencies)
}

pub fn list_in_order(level: &DependencyLevel) -> Vec<String> {
    let mut ordered: Vec<(usize, String)> = level
        .units
        .iter()
        .map(|ranked| (ranked.order, ranked.id.clone()))
        .collect();

    ordered.sort();

    ordered.into_iter().map(|(_, unit_id)| unit_id).collect()
}

pub const HOME: &str = "ts:web/src/pages/Home.tsx:Home";

pub const HOME_TITLE: &str = "ts:web/src/pages/Home.tsx:Title";
