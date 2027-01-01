use std::collections::{BTreeMap, BTreeSet};

use crate::compare::ChangeKind;
use crate::graph::CodeGraph;
use crate::schema::{Edge, EdgeKind};
use crate::trace::impact_graph::is_frontend_id;
use crate::trace::route_trace::{
    EdgesBySource, convert_graph_edge, group_edges_by_source, walk_page,
};
use crate::trace::{
    ApiPath, BackendTree, ChangeTrace, GraphEdge, PageRoute, TABLE_ID_PREFIX, TouchedPath,
    TouchedPathKind, trace_backend_trees, trace_page_routes,
};

struct TouchScope {
    change_ids: BTreeSet<String>,
    from_base: bool,
}

#[must_use]
pub fn collect_touched_paths(
    changes: &[ChangeTrace],
    base: &CodeGraph,
    head: &CodeGraph,
    head_routes: &[PageRoute],
    head_trees: &[BackendTree],
) -> Vec<TouchedPath> {
    let head_scope = TouchScope {
        change_ids: list_change_ids(changes, |kind| kind != ChangeKind::Removed),
        from_base: false,
    };
    let base_scope = TouchScope {
        change_ids: list_change_ids(changes, |kind| kind == ChangeKind::Removed),
        from_base: true,
    };
    let mut touched_paths = match_routes(&head_scope, head, head_routes, head_trees);

    if !base_scope.change_ids.is_empty() {
        let base_routes = trace_page_routes(base);
        let base_trees = trace_backend_trees(base);

        touched_paths.extend(match_routes(&base_scope, base, &base_routes, &base_trees));
    }

    touched_paths.sort_by(|left, right| {
        let left_key = (&left.page_id, &left.route, left.kind, left.from_base);

        left_key.cmp(&(&right.page_id, &right.route, right.kind, right.from_base))
    });

    touched_paths
}

fn list_change_ids(
    changes: &[ChangeTrace],
    is_wanted: impl Fn(ChangeKind) -> bool,
) -> BTreeSet<String> {
    changes
        .iter()
        .filter(|change| is_wanted(change.change))
        .map(|change| change.id.clone())
        .collect()
}

fn match_routes(
    scope: &TouchScope,
    graph: &CodeGraph,
    page_routes: &[PageRoute],
    backend_trees: &[BackendTree],
) -> Vec<TouchedPath> {
    let trees_by_entry: BTreeMap<&str, &BackendTree> = backend_trees
        .iter()
        .map(|tree| (tree.entry_id.as_str(), tree))
        .collect();
    let edges_by_source = group_edges_by_source(&graph.edges);
    let page_paths = page_routes.iter().flat_map(|page_route| {
        let mut paths = match_api_paths(page_route, scope, &trees_by_entry);

        paths.extend(find_screen_path(page_route, scope, graph, &edges_by_source));

        paths
    });
    let entry_paths = match_entries(scope, graph, page_routes, backend_trees);

    page_paths.chain(entry_paths).collect()
}

fn match_api_paths(
    page_route: &PageRoute,
    scope: &TouchScope,
    trees_by_entry: &BTreeMap<&str, &BackendTree>,
) -> Vec<TouchedPath> {
    page_route
        .api_paths
        .iter()
        .filter_map(|api_path| {
            let trees: Vec<&BackendTree> = api_path
                .entry_ids
                .iter()
                .filter_map(|entry_id| trees_by_entry.get(entry_id.as_str()).copied())
                .collect();
            let hits = list_hits(scope, &collect_api_nodes(api_path, &trees));

            (!hits.is_empty()).then(|| TouchedPath {
                kind: TouchedPathKind::Api,
                page_id: Some(page_route.page_id.clone()),
                entry_ids: api_path.entry_ids.clone(),
                route: api_path.route.clone(),
                change_ids: hits,
                frontend_edges: api_path.frontend_edges.clone(),
                backend_edges: list_base_edges(&trees, scope),
                from_base: scope.from_base,
                truncated: trees.iter().any(|tree| tree.truncated),
            })
        })
        .collect()
}

fn collect_api_nodes<'route>(
    api_path: &'route ApiPath,
    trees: &[&'route BackendTree],
) -> BTreeSet<&'route str> {
    let tree_edges = trees.iter().flat_map(|tree| &tree.edges);

    api_path
        .frontend_edges
        .iter()
        .chain(tree_edges)
        .flat_map(|edge| [edge.from.as_str(), edge.to.as_str()])
        .collect()
}

fn list_hits(scope: &TouchScope, nodes: &BTreeSet<&str>) -> Vec<String> {
    scope
        .change_ids
        .iter()
        .filter(|change_id| nodes.contains(change_id.as_str()))
        .cloned()
        .collect()
}

fn list_base_edges(trees: &[&BackendTree], scope: &TouchScope) -> Vec<GraphEdge> {
    if !scope.from_base {
        return Vec::new();
    }

    let mut base_edges: Vec<GraphEdge> = trees
        .iter()
        .flat_map(|tree| tree.edges.iter().cloned())
        .collect();

    base_edges.sort();
    base_edges.dedup();

    base_edges
}

fn find_screen_path(
    page_route: &PageRoute,
    scope: &TouchScope,
    graph: &CodeGraph,
    edges_by_source: &EdgesBySource<'_>,
) -> Option<TouchedPath> {
    let page_edges = walk_page(&page_route.page_id, graph, edges_by_source);
    let parents = map_first_parents(&page_edges);
    let api_nodes: BTreeSet<&str> = page_route
        .api_paths
        .iter()
        .flat_map(|api_path| &api_path.frontend_edges)
        .flat_map(|edge| [edge.from.as_str(), edge.to.as_str()])
        .collect();
    let hits: Vec<String> = scope
        .change_ids
        .iter()
        .filter(|change_id| is_frontend_id(change_id) && parents.contains_key(change_id.as_str()))
        .filter(|change_id| !api_nodes.contains(change_id.as_str()))
        .cloned()
        .collect();

    (!hits.is_empty()).then(|| TouchedPath {
        kind: TouchedPathKind::Screen,
        page_id: Some(page_route.page_id.clone()),
        entry_ids: Vec::new(),
        route: page_route.route.clone(),
        frontend_edges: collect_chain_edges(&hits, &parents),
        change_ids: hits,
        backend_edges: Vec::new(),
        from_base: scope.from_base,
        truncated: false,
    })
}

fn map_first_parents<'graph>(page_edges: &[&'graph Edge]) -> BTreeMap<&'graph str, &'graph Edge> {
    let mut parents: BTreeMap<&'graph str, &'graph Edge> = BTreeMap::new();

    for edge in page_edges
        .iter()
        .filter(|edge| edge.kind != EdgeKind::Requests)
    {
        parents.entry(edge.to.as_str()).or_insert(edge);
    }

    parents
}

fn collect_chain_edges(hits: &[String], parents: &BTreeMap<&str, &Edge>) -> Vec<GraphEdge> {
    let mut chain_edges: BTreeSet<GraphEdge> = BTreeSet::new();

    for hit in hits {
        add_chain_edges(hit, parents, &mut chain_edges);
    }

    chain_edges.into_iter().collect()
}

fn add_chain_edges(
    hit: &str,
    parents: &BTreeMap<&str, &Edge>,
    chain_edges: &mut BTreeSet<GraphEdge>,
) {
    let mut current = hit;

    while let Some(edge) = parents.get(current) {
        current = edge.from.as_str();

        if !chain_edges.insert(convert_graph_edge(edge)) {
            break;
        }
    }
}

fn match_entries(
    scope: &TouchScope,
    graph: &CodeGraph,
    page_routes: &[PageRoute],
    backend_trees: &[BackendTree],
) -> Vec<TouchedPath> {
    let called_entries: BTreeSet<&str> = page_routes
        .iter()
        .flat_map(|page_route| &page_route.api_paths)
        .flat_map(|api_path| &api_path.entry_ids)
        .map(String::as_str)
        .collect();

    backend_trees
        .iter()
        .filter(|tree| !called_entries.contains(tree.entry_id.as_str()))
        .filter_map(|tree| {
            let mut nodes = collect_tree_nodes(tree);
            let route = graph.entrypoints_by_id.get(&tree.entry_id).map_or_else(
                || tree.entry_id.clone(),
                |entrypoint| entrypoint.route.clone(),
            );

            nodes.insert(tree.entry_id.as_str());

            let hits = list_hits(scope, &nodes);

            (!hits.is_empty()).then(|| TouchedPath {
                kind: TouchedPathKind::Entry,
                page_id: None,
                entry_ids: vec![tree.entry_id.clone()],
                route,
                change_ids: hits,
                frontend_edges: Vec::new(),
                backend_edges: list_base_edges(&[tree], scope),
                from_base: scope.from_base,
                truncated: tree.truncated,
            })
        })
        .collect()
}

fn collect_tree_nodes(tree: &BackendTree) -> BTreeSet<&str> {
    tree.edges
        .iter()
        .flat_map(|edge| [edge.from.as_str(), edge.to.as_str()])
        .collect()
}

#[must_use]
pub fn filter_touched_trees(
    backend_trees: Vec<BackendTree>,
    touched_paths: &[TouchedPath],
    external_callers: &BTreeSet<&str>,
) -> Vec<BackendTree> {
    let touched_entries: BTreeSet<&str> = touched_paths
        .iter()
        .filter(|touched_path| !touched_path.from_base)
        .flat_map(|touched_path| &touched_path.entry_ids)
        .map(String::as_str)
        .collect();
    let kept_ids: BTreeSet<&str> = touched_paths
        .iter()
        .flat_map(|touched_path| &touched_path.change_ids)
        .map(String::as_str)
        .chain(external_callers.iter().copied())
        .collect();

    backend_trees
        .into_iter()
        .filter(|tree| touched_entries.contains(tree.entry_id.as_str()))
        .map(|tree| filter_tree_edges(tree, &kept_ids))
        .collect()
}

fn filter_tree_edges(tree: BackendTree, kept_ids: &BTreeSet<&str>) -> BackendTree {
    let wanted_nodes = collect_wanted_nodes(&tree.edges, kept_ids);
    let edges = tree
        .edges
        .into_iter()
        .filter(|edge| wanted_nodes.contains(&edge.to))
        .collect();

    BackendTree {
        entry_id: tree.entry_id,
        edges,
        tables: tree.tables,
        truncated: tree.truncated,
    }
}

fn collect_wanted_nodes(edges: &[GraphEdge], kept_ids: &BTreeSet<&str>) -> BTreeSet<String> {
    let mut sources_by_target: BTreeMap<&str, Vec<&str>> = BTreeMap::new();

    for edge in edges {
        sources_by_target
            .entry(edge.to.as_str())
            .or_default()
            .push(edge.from.as_str());
    }

    let mut wanted_nodes: BTreeSet<String> = sources_by_target
        .keys()
        .filter(|target| target.starts_with(TABLE_ID_PREFIX) || kept_ids.contains(*target))
        .map(|target| (*target).to_owned())
        .collect();
    let mut queue: Vec<String> = wanted_nodes.iter().cloned().collect();

    while let Some(current) = queue.pop() {
        let sources = sources_by_target
            .get(current.as_str())
            .map_or(&[][..], Vec::as_slice);
        let unvisited: Vec<String> = sources
            .iter()
            .map(|source| (*source).to_owned())
            .filter(|source| wanted_nodes.insert(source.clone()))
            .collect();

        queue.extend(unvisited);
    }

    wanted_nodes
}

#[must_use]
pub fn collect_touched_nodes(
    touched_paths: &[TouchedPath],
    backend_trees: &[BackendTree],
) -> BTreeSet<String> {
    let path_edges = touched_paths.iter().flat_map(|touched_path| {
        touched_path
            .frontend_edges
            .iter()
            .chain(&touched_path.backend_edges)
    });
    let tree_edges = backend_trees.iter().flat_map(|tree| &tree.edges);
    let entry_ids = touched_paths
        .iter()
        .flat_map(|touched_path| touched_path.entry_ids.iter().cloned());

    path_edges
        .chain(tree_edges)
        .flat_map(|edge| [edge.from.clone(), edge.to.clone()])
        .chain(entry_ids)
        .collect()
}
