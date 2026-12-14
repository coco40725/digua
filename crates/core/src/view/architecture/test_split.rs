use std::collections::BTreeSet;

use crate::graph::CodeGraph;
use crate::schema::{ProjectEntry, Snapshot, Symbol, TypeDeclaration};
use crate::trace::convert_edge_kind;
use crate::view::ViewEdge;
use crate::view::architecture::test_location::is_test_project_name;
use crate::view::architecture::{
    SystemClass, SystemProject, SystemRegion, build_system_map, is_test_location,
};

const CSHARP_PREFIX: &str = "cs:";
const SCRIPT_PREFIX: &str = "ts:";
const ID_SEPARATOR: char = ':';

/// 拿掉測試的快照：測試的符號、型別、專案，以及從測試出發或連到測試的線、請求、外部呼叫、資料表存取、追不到的引用。
#[must_use]
pub fn strip_tests(snapshot: &Snapshot) -> Snapshot {
    let test_ids = collect_test_ids(snapshot);
    let is_kept = |symbol_id: &String| {
        !test_ids.contains(symbol_id.as_str()) && !is_test_reference(symbol_id)
    };

    Snapshot {
        projects: filter_items(&snapshot.projects, |project| !is_test_project(project)),
        symbols: filter_items(&snapshot.symbols, |symbol| is_kept(&symbol.id)),
        type_declarations: filter_items(&snapshot.type_declarations, |declaration| {
            !is_test_declaration(declaration)
        }),
        edges: filter_items(&snapshot.edges, |edge| {
            is_kept(&edge.from) && is_kept(&edge.to)
        }),
        db_access: filter_items(&snapshot.db_access, |access| is_kept(&access.from)),
        unresolved: filter_items(&snapshot.unresolved, |reference| is_kept(&reference.from)),
        outbound_requests: filter_items(&snapshot.outbound_requests, |request| {
            is_kept(&request.from)
        }),
        external_calls: filter_items(&snapshot.external_calls, |call| is_kept(&call.from)),
        ..snapshot.clone()
    }
}

/// 測試類別和它們用到的類別（`uses`），從含測試的完整快照算；只拿來算測試覆蓋。
#[must_use]
pub fn collect_test_classes(snapshot: &Snapshot) -> Vec<SystemClass> {
    let test_ids = collect_test_ids(snapshot);
    let graph = CodeGraph::new(snapshot);
    let test_edges: Vec<ViewEdge> = graph
        .edges
        .iter()
        .filter(|edge| test_ids.contains(edge.from.as_str()) || is_test_reference(&edge.from))
        .map(|edge| ViewEdge::new(&edge.from, &edge.to, convert_edge_kind(edge.kind).into()))
        .collect();
    let map = build_system_map(
        snapshot,
        &graph.linked_requests,
        &test_edges,
        &BTreeSet::new(),
    );

    map.projects
        .into_iter()
        .flat_map(list_test_classes)
        .collect()
}

fn list_test_classes(project: SystemProject) -> Vec<SystemClass> {
    let is_test_project =
        project.region == SystemRegion::Backend && is_test_project_name(&project.name);

    project
        .modules
        .into_iter()
        .flat_map(|module| module.classes)
        .filter(|class| is_test_project || is_test_location(&class.path))
        .collect()
}

fn collect_test_ids(snapshot: &Snapshot) -> BTreeSet<&str> {
    snapshot
        .symbols
        .iter()
        .filter(|symbol| is_test_symbol(symbol))
        .map(|symbol| symbol.id.as_str())
        .collect()
}

fn filter_items<Item: Clone>(items: &[Item], is_kept: impl Fn(&Item) -> bool) -> Vec<Item> {
    items.iter().filter(|item| is_kept(item)).cloned().collect()
}

fn is_test_symbol(symbol: &Symbol) -> bool {
    is_test_location(&symbol.location.path) || is_test_assembly(&symbol.id)
}

fn is_test_declaration(declaration: &TypeDeclaration) -> bool {
    is_test_location(&declaration.location.path) || is_test_assembly(&declaration.id)
}

fn is_test_project(project: &ProjectEntry) -> bool {
    let file_stem = project
        .path
        .rsplit('/')
        .next()
        .and_then(|file_name| file_name.rsplit_once('.'))
        .map(|(stem, _)| stem);
    let project_name = project.assembly.as_deref().or(file_stem);

    is_test_location(&project.path) || project_name.is_some_and(is_test_project_name)
}

fn is_test_reference(symbol_id: &str) -> bool {
    let script_path = symbol_id
        .strip_prefix(SCRIPT_PREFIX)
        .and_then(|rest| rest.rsplit_once(ID_SEPARATOR))
        .map(|(path, _)| path);

    is_test_assembly(symbol_id) || script_path.is_some_and(is_test_location)
}

fn is_test_assembly(symbol_id: &str) -> bool {
    symbol_id
        .strip_prefix(CSHARP_PREFIX)
        .and_then(|rest| rest.split(ID_SEPARATOR).next())
        .is_some_and(is_test_project_name)
}
