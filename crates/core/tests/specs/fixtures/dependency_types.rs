use digua_core::schema::{
    Edge, ProjectEntry, ProjectStatus, Snapshot, SourceLocation, Symbol, TypeDeclaration,
    TypeDeclarationKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::DependencyMap;
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};

use crate::support::{build_snapshot, build_symbol};

pub fn build_located(id: &str, name: &str, path: &str) -> Symbol {
    let mut symbol = build_symbol(id, "same");

    name.clone_into(&mut symbol.name);
    path.clone_into(&mut symbol.location.path);

    symbol
}

pub fn create_declaration(id: &str, path: &str) -> TypeDeclaration {
    TypeDeclaration {
        id: id.to_owned(),
        kind: TypeDeclarationKind::Class,
        name: id.rsplit(['.', ':']).next().unwrap_or(id).to_owned(),
        location: SourceLocation {
            path: path.to_owned(),
            start_line: 1,
            end_line: 40,
        },
    }
}

pub fn build_project(name: &str) -> ProjectEntry {
    ProjectEntry {
        path: format!("{name}/{name}.csproj"),
        assembly: Some(name.to_owned()),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

pub fn build_backend(
    symbols: Vec<Symbol>,
    edges: Vec<Edge>,
    declarations: Vec<TypeDeclaration>,
) -> Snapshot {
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = ["Ims.Api", "MesRedo"].map(build_project).to_vec();
    snapshot.type_declarations = declarations;

    snapshot
}

pub fn build_map(snapshot: &Snapshot) -> DependencyMap {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, ReportInputs::default());
    let view: ViewData = build_view_data(&report, (snapshot, snapshot), extensions);

    view.architecture
        .map_or_else(DependencyMap::default, |architecture| {
            architecture.dependencies
        })
}

pub fn count_cycles(map: &DependencyMap) -> usize {
    map.levels.iter().map(|level| level.cycles.len()).sum()
}

pub fn build_frontend_symbol(id: &str) -> Symbol {
    let file_path = id.trim_start_matches("ts:").split(':').next().unwrap_or(id);

    build_located(id, id.rsplit(':').next().unwrap_or(id), file_path)
}

pub fn list_root_edges(map: &DependencyMap) -> Vec<String> {
    map.find_level(None).map_or_else(Vec::new, |level| {
        level
            .edges
            .iter()
            .map(|edge| format!("{} > {}", edge.from, edge.to))
            .collect()
    })
}
