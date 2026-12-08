use std::collections::{BTreeMap, BTreeSet, VecDeque};

use crate::impact::impact_graph::{convert_edge_kind, is_frontend_id};
use crate::impact::traced_graph::TracedGraph;
use crate::impact::{ApiPath, GraphEdge, PageRoute};
use crate::schema::{Edge, EdgeKind, EntrypointKind};

type EdgesBySource<'graph> = BTreeMap<&'graph str, Vec<&'graph Edge>>;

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

fn group_edges_by_source(edges: &[Edge]) -> EdgesBySource<'_> {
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
    let requests_by_entry = group_requests_by_entry(&page_edges);
    let mut api_paths: Vec<ApiPath> = requests_by_entry
        .into_iter()
        .map(|(entry_id, request_ids)| build_api_path(entry_id, request_ids, &page_edges, graph))
        .collect();

    api_paths
        .sort_by(|left, right| (&left.route, &left.entry_id).cmp(&(&right.route, &right.entry_id)));

    PageRoute {
        page_id: page_id.to_owned(),
        route: route.to_owned(),
        api_paths,
    }
}

fn walk_page<'graph>(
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

fn group_requests_by_entry(page_edges: &[&Edge]) -> BTreeMap<String, BTreeSet<String>> {
    let mut requests_by_entry: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();

    for edge in page_edges
        .iter()
        .filter(|edge| edge.kind == EdgeKind::Requests)
    {
        requests_by_entry
            .entry(edge.to.clone())
            .or_default()
            .insert(edge.from.clone());
    }

    requests_by_entry
}

fn build_api_path(
    entry_id: String,
    request_ids: BTreeSet<String>,
    page_edges: &[&Edge],
    graph: &TracedGraph,
) -> ApiPath {
    let on_path = collect_ancestors(&request_ids, page_edges);
    let mut frontend_edges: Vec<GraphEdge> = page_edges
        .iter()
        .filter(|edge| is_on_api_path(edge, &on_path, &entry_id))
        .map(|edge| GraphEdge {
            from: edge.from.clone(),
            to: edge.to.clone(),
            kind: convert_edge_kind(edge.kind),
        })
        .collect();
    let route = graph
        .entrypoints_by_id
        .get(&entry_id)
        .map_or_else(|| entry_id.clone(), |entrypoint| entrypoint.route.clone());

    frontend_edges.sort();
    frontend_edges.dedup();

    ApiPath {
        entry_id,
        route,
        request_ids: request_ids.into_iter().collect(),
        frontend_edges,
    }
}

fn collect_ancestors(request_ids: &BTreeSet<String>, page_edges: &[&Edge]) -> BTreeSet<String> {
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

    let mut ancestors = request_ids.clone();
    let mut queue: VecDeque<String> = request_ids.iter().cloned().collect();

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

fn is_on_api_path(edge: &Edge, on_path: &BTreeSet<String>, entry_id: &str) -> bool {
    let from_on_path = on_path.contains(&edge.from);

    if edge.kind == EdgeKind::Requests {
        return from_on_path && edge.to == entry_id;
    }

    from_on_path && on_path.contains(&edge.to)
}
