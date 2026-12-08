use std::collections::{BTreeMap, BTreeSet, VecDeque};

use crate::impact::collect_change_tables;
use crate::impact::impact_graph::{build_table_edges, convert_edge_kind, is_frontend_id};
use crate::impact::traced_graph::TracedGraph;
use crate::impact::{ApiPath, BackendTree, GraphEdge, PageRoute};
use crate::schema::{Edge, EdgeKind, EntrypointKind};

pub(crate) type EdgesBySource<'graph> = BTreeMap<&'graph str, Vec<&'graph Edge>>;

const MAX_TREE_SYMBOLS: usize = 400;
const ROOT_TYPE_PREFIXES: [&str; 3] = ["Query.", "Mutation.", "Subscription."];

struct BackendWalk {
    visited: BTreeSet<String>,
    queue: VecDeque<String>,
    tree_edges: Vec<GraphEdge>,
    truncated: bool,
}

impl BackendWalk {
    fn new(entry_id: &str) -> Self {
        Self {
            visited: BTreeSet::from([entry_id.to_owned()]),
            queue: VecDeque::from([entry_id.to_owned()]),
            tree_edges: Vec::new(),
            truncated: false,
        }
    }

    fn add_step(&mut self, edge: &Edge) {
        let is_new = !self.visited.contains(&edge.to);
        let is_over_limit = is_new && self.visited.len() >= MAX_TREE_SYMBOLS;

        self.truncated = self.truncated || is_over_limit;

        if is_over_limit {
            return;
        }

        self.tree_edges.push(convert_graph_edge(edge));

        if is_new {
            self.visited.insert(edge.to.clone());
            self.queue.push_back(edge.to.clone());
        }
    }
}

#[must_use]
pub fn trace_page_routes(graph: &TracedGraph) -> Vec<PageRoute> {
    let edges_by_source = group_edges_by_source(&graph.edges);
    let mut page_routes: Vec<PageRoute> = graph
        .entrypoints_by_id
        .iter()
        .filter(|(_, entrypoint)| entrypoint.kind == EntrypointKind::Page)
        .map(|(page_id, entrypoint)| {
            trace_page_route(page_id, &entrypoint.route, graph, &edges_by_source)
        })
        .collect();

    page_routes
        .sort_by(|left, right| (&left.route, &left.page_id).cmp(&(&right.route, &right.page_id)));

    page_routes
}

pub(crate) fn group_edges_by_source(edges: &[Edge]) -> EdgesBySource<'_> {
    let mut edges_by_source: EdgesBySource<'_> = BTreeMap::new();

    for edge in edges {
        edges_by_source
            .entry(edge.from.as_str())
            .or_default()
            .push(edge);
    }

    edges_by_source
}

fn trace_page_route(
    page_id: &str,
    route: &str,
    graph: &TracedGraph,
    edges_by_source: &EdgesBySource<'_>,
) -> PageRoute {
    let page_edges = walk_page(page_id, graph, edges_by_source);
    let entries_by_request = group_entries_by_request(&page_edges);
    let mut api_paths: Vec<ApiPath> = entries_by_request
        .into_iter()
        .map(|(request_id, entry_ids)| build_api_path(request_id, entry_ids, &page_edges, graph))
        .collect();

    api_paths.sort_by(|left, right| {
        (&left.route, &left.request_id).cmp(&(&right.route, &right.request_id))
    });

    PageRoute {
        page_id: page_id.to_owned(),
        route: route.to_owned(),
        api_paths,
    }
}

pub(crate) fn walk_page<'graph>(
    page_id: &str,
    graph: &TracedGraph,
    edges_by_source: &EdgesBySource<'graph>,
) -> Vec<&'graph Edge> {
    let mut visited = BTreeSet::from([page_id.to_owned()]);
    let mut queue = VecDeque::from([page_id.to_owned()]);
    let mut page_edges: Vec<&'graph Edge> = Vec::new();

    while let Some(current) = queue.pop_front() {
        let step_edges = list_page_steps(&current, graph, edges_by_source);
        let unvisited: Vec<String> = step_edges
            .iter()
            .filter(|edge| edge.kind != EdgeKind::Requests)
            .map(|edge| edge.to.clone())
            .filter(|target| visited.insert(target.clone()))
            .collect();

        page_edges.extend(step_edges);
        queue.extend(unvisited);
    }

    page_edges
}

fn list_page_steps<'graph>(
    current: &str,
    graph: &TracedGraph,
    edges_by_source: &EdgesBySource<'graph>,
) -> Vec<&'graph Edge> {
    edges_by_source
        .get(current)
        .map_or(&[][..], Vec::as_slice)
        .iter()
        .copied()
        .filter(|edge| is_page_step(edge, graph))
        .collect()
}

fn is_page_step(edge: &Edge, graph: &TracedGraph) -> bool {
    let is_other_page = graph
        .entrypoints_by_id
        .get(&edge.to)
        .is_some_and(|entrypoint| entrypoint.kind == EntrypointKind::Page);

    edge.kind == EdgeKind::Requests || (is_frontend_id(&edge.to) && !is_other_page)
}

fn group_entries_by_request(page_edges: &[&Edge]) -> BTreeMap<String, BTreeSet<String>> {
    let mut entries_by_request: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();

    for edge in page_edges
        .iter()
        .filter(|edge| edge.kind == EdgeKind::Requests)
    {
        entries_by_request
            .entry(edge.from.clone())
            .or_default()
            .insert(edge.to.clone());
    }

    entries_by_request
}

fn build_api_path(
    request_id: String,
    entry_ids: BTreeSet<String>,
    page_edges: &[&Edge],
    graph: &TracedGraph,
) -> ApiPath {
    let on_path = collect_ancestors(&request_id, page_edges);
    let mut frontend_edges: Vec<GraphEdge> = page_edges
        .iter()
        .filter(|edge| is_on_api_path(edge, &on_path, &request_id))
        .map(|edge| convert_graph_edge(edge))
        .collect();

    frontend_edges.sort();
    frontend_edges.dedup();

    ApiPath {
        route: describe_api_route(&request_id, &entry_ids, graph),
        request_id,
        entry_ids: entry_ids.into_iter().collect(),
        frontend_edges,
    }
}

fn describe_api_route(
    request_id: &str,
    entry_ids: &BTreeSet<String>,
    graph: &TracedGraph,
) -> String {
    let root_routes: Vec<&str> = entry_ids
        .iter()
        .filter_map(|entry_id| graph.entrypoints_by_id.get(entry_id))
        .filter(|entrypoint| {
            entrypoint.kind != EntrypointKind::Graphql || is_root_field(&entrypoint.route)
        })
        .map(|entrypoint| entrypoint.route.as_str())
        .collect();

    if root_routes.is_empty() {
        return graph.find_name(request_id).unwrap_or(request_id).to_owned();
    }

    root_routes.join(" + ")
}

fn is_root_field(route: &str) -> bool {
    ROOT_TYPE_PREFIXES
        .iter()
        .any(|prefix| route.starts_with(prefix))
}

fn collect_ancestors(request_id: &str, page_edges: &[&Edge]) -> BTreeSet<String> {
    let mut sources_by_target: BTreeMap<&str, Vec<&str>> = BTreeMap::new();

    for edge in page_edges
        .iter()
        .filter(|edge| edge.kind != EdgeKind::Requests)
    {
        sources_by_target
            .entry(edge.to.as_str())
            .or_default()
            .push(edge.from.as_str());
    }

    let mut ancestors = BTreeSet::from([request_id.to_owned()]);
    let mut queue = VecDeque::from([request_id.to_owned()]);

    while let Some(current) = queue.pop_front() {
        let sources = sources_by_target
            .get(current.as_str())
            .map_or(&[][..], Vec::as_slice);
        let unvisited: Vec<String> = sources
            .iter()
            .map(|source| (*source).to_owned())
            .filter(|source| ancestors.insert(source.clone()))
            .collect();

        queue.extend(unvisited);
    }

    ancestors
}

fn is_on_api_path(edge: &Edge, on_path: &BTreeSet<String>, request_id: &str) -> bool {
    let from_on_path = on_path.contains(&edge.from);

    if edge.kind == EdgeKind::Requests {
        return edge.from == request_id;
    }

    from_on_path && on_path.contains(&edge.to)
}

pub(crate) fn convert_graph_edge(edge: &Edge) -> GraphEdge {
    GraphEdge {
        from: edge.from.clone(),
        to: edge.to.clone(),
        kind: convert_edge_kind(edge.kind),
    }
}

#[must_use]
pub fn trace_backend_trees(graph: &TracedGraph) -> Vec<BackendTree> {
    let edges_by_source = group_edges_by_source(&graph.edges);

    graph
        .entrypoints_by_id
        .iter()
        .filter(|(_, entrypoint)| entrypoint.kind != EntrypointKind::Page)
        .map(|(entry_id, _)| trace_backend_tree(entry_id, graph, &edges_by_source))
        .collect()
}

#[must_use]
pub fn trace_entry_tree(entry_id: &str, graph: &TracedGraph) -> BackendTree {
    let edges_by_source = group_edges_by_source(&graph.edges);

    trace_backend_tree(entry_id, graph, &edges_by_source)
}

fn trace_backend_tree(
    entry_id: &str,
    graph: &TracedGraph,
    edges_by_source: &EdgesBySource<'_>,
) -> BackendTree {
    let walk = walk_backend(entry_id, edges_by_source);
    let table_edges = walk.visited.iter().flat_map(|id| {
        graph
            .sql_by_symbol
            .get(id)
            .map_or_else(Vec::new, |statements| {
                build_table_edges(id, statements, graph)
            })
    });
    let mut edges: Vec<GraphEdge> = walk.tree_edges.iter().cloned().chain(table_edges).collect();

    edges.sort();
    edges.dedup();

    BackendTree {
        entry_id: entry_id.to_owned(),
        edges,
        tables: collect_change_tables(&walk.visited, graph),
        truncated: walk.truncated,
    }
}

fn walk_backend(entry_id: &str, edges_by_source: &EdgesBySource<'_>) -> BackendWalk {
    let mut walk = BackendWalk::new(entry_id);

    while let Some(current) = walk.queue.pop_front() {
        let step_edges = list_backend_steps(&current, edges_by_source);

        for edge in &step_edges {
            walk.add_step(edge);
        }
    }

    walk
}

fn list_backend_steps<'graph>(
    current: &str,
    edges_by_source: &EdgesBySource<'graph>,
) -> Vec<&'graph Edge> {
    edges_by_source
        .get(current)
        .map_or(&[][..], Vec::as_slice)
        .iter()
        .copied()
        .filter(|edge| edge.kind != EdgeKind::Requests && !is_frontend_id(&edge.to))
        .collect()
}
