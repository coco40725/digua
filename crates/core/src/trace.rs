pub mod sql;

mod api_path;
mod backend_step;
mod backend_steps;
mod backend_tree;
mod change_trace;
mod entrypoint_path;
mod graph_edge;
mod graph_edge_kind;
mod graph_node;
mod impact_graph;
mod impact_report;
mod node_layer;
mod page_route;
mod route_trace;
mod symbol_reach;
mod table_impact;
mod touch_trace;
mod touched_path;
mod touched_path_kind;

pub use api_path::ApiPath;
pub(crate) use backend_step::BackendStep;
pub(crate) use backend_steps::BackendSteps;
pub use backend_tree::BackendTree;
pub use change_trace::ChangeTrace;
pub use entrypoint_path::EntrypointPath;
pub use graph_edge::GraphEdge;
pub use graph_edge_kind::GraphEdgeKind;
pub use graph_node::GraphNode;
pub use impact_graph::{ImpactGraph, TABLE_ID_PREFIX};
pub(crate) use impact_graph::{
    build_table_edges, classify_layer, convert_edge_kind, create_db_set_node,
};
pub use impact_report::ImpactReport;
pub use node_layer::NodeLayer;
pub use page_route::PageRoute;
pub use route_trace::{trace_backend_trees, trace_entry_tree, trace_page_routes};
pub use symbol_reach::SymbolReach;
pub use table_impact::TableImpact;
pub use touched_path::TouchedPath;
pub use touched_path_kind::TouchedPathKind;

use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet, VecDeque};

use crate::compare::{ChangeKind, SymbolChange, compare_snapshots};
use crate::graph::CodeGraph;
use crate::schema::{EntrypointKind, Snapshot};
use crate::trace::sql::{SqlOperation, TableAccess, collect_table_aliases, parse_aliased_accesses};

const MAX_REACHED_SYMBOLS: usize = 5000;
const MAX_PATHS_PER_PAGE: usize = 5;

/// base 和 head 各自的圖，表名照兩邊一起整理出的寫法。
#[must_use]
pub fn create_code_graphs(base: &Snapshot, head: &Snapshot) -> (CodeGraph, CodeGraph) {
    let table_aliases = collect_table_aliases(&[base, head]);
    let mut base_graph = CodeGraph::new(base);
    let mut head_graph = CodeGraph::new(head);

    base_graph.table_aliases = table_aliases.clone();
    head_graph.table_aliases = table_aliases;

    (base_graph, head_graph)
}

#[must_use]
pub fn trace_impact(base: &Snapshot, head: &Snapshot) -> ImpactReport {
    let (base_graph, head_graph) = create_code_graphs(base, head);
    let changes: Vec<ChangeTrace> = compare_snapshots(base, head)
        .iter()
        .map(|change| trace_change(change, &base_graph, &head_graph))
        .collect();
    let unreached = changes
        .iter()
        .filter(|trace| trace.entrypoints.is_empty())
        .map(|trace| trace.id.clone())
        .collect();
    let tables = merge_table_impacts(changes.iter().flat_map(|trace| trace.tables.iter()));
    let page_routes = trace_page_routes(&head_graph);
    let all_trees = trace_backend_trees(&head_graph);
    let touched_paths = touch_trace::collect_touched_paths(
        &changes,
        &base_graph,
        &head_graph,
        &page_routes,
        &all_trees,
    );
    let external_callers = head
        .external_calls
        .iter()
        .map(|call| call.from.as_str())
        .collect();
    let backend_trees =
        touch_trace::filter_touched_trees(all_trees, &touched_paths, &external_callers);
    let touched_nodes = touch_trace::collect_touched_nodes(&touched_paths, &backend_trees);
    let graph = ImpactGraph::new(&changes, &touched_nodes, &base_graph, &head_graph);

    ImpactReport {
        base: base.revision.clone(),
        head: head.revision.clone(),
        projects: head.projects.clone(),
        changes,
        unreached,
        tables,
        unresolved_count: head.unresolved.len(),
        request_target_count: head_graph.linked_requests.target_count,
        unmatched_request_targets: head_graph.linked_requests.unmatched_targets.clone(),
        graph,
        page_routes,
        backend_trees,
        touched_paths,
    }
}

fn trace_change(
    change: &SymbolChange,
    base_graph: &CodeGraph,
    head_graph: &CodeGraph,
) -> ChangeTrace {
    let graph = if change.change == ChangeKind::Removed {
        base_graph
    } else {
        head_graph
    };
    let parents = walk_callers(&change.id, &change.id, graph);
    let reached = walk_callees(&change.id, graph);
    let SymbolReach {
        entrypoints,
        tables,
    } = collect_reach(&change.id, &parents, &reached, graph);
    let nodes = collect_change_nodes(&parents, &reached, &tables, graph);
    let symbol = graph.symbols_by_id.get(&change.id);

    ChangeTrace {
        id: change.id.clone(),
        name: symbol.map_or_else(|| change.id.clone(), |symbol| symbol.name.clone()),
        kind: symbol.map(|symbol| symbol.kind),
        change: change.change,
        entrypoints,
        tables,
        nodes,
    }
}

#[must_use]
pub fn trace_symbol_reach(id: &str, graph: &CodeGraph) -> SymbolReach {
    let parents = walk_callers(id, id, graph);
    let reached = walk_callees(id, graph);

    collect_reach(id, &parents, &reached, graph)
}

fn collect_reach(
    id: &str,
    parents: &BTreeMap<String, Option<String>>,
    reached: &BTreeSet<String>,
    graph: &CodeGraph,
) -> SymbolReach {
    SymbolReach {
        entrypoints: collect_entrypoint_paths(id, parents, graph),
        tables: collect_change_tables(reached, graph),
    }
}

fn walk_callers(start: &str, origin: &str, graph: &CodeGraph) -> BTreeMap<String, Option<String>> {
    let mut parents: BTreeMap<String, Option<String>> = BTreeMap::from([(start.to_owned(), None)]);
    let mut queue = VecDeque::from([start.to_owned()]);

    while let Some(current) = queue.pop_front() {
        let next_callers = collect_unvisited_callers(&current, origin, graph, &parents);

        for caller in next_callers {
            parents.insert(caller.clone(), Some(current.clone()));
            queue.push_back(caller);
        }
    }

    parents
}

fn collect_unvisited_callers(
    current: &str,
    origin: &str,
    graph: &CodeGraph,
    parents: &BTreeMap<String, Option<String>>,
) -> Vec<String> {
    let is_passed_entrypoint = current != origin && graph.entrypoints_by_id.contains_key(current);
    let callers = if is_passed_entrypoint {
        graph.callers.list_requesters(current)
    } else {
        graph.callers.list_callers(current)
    };

    callers
        .iter()
        .filter(|caller| !parents.contains_key(*caller))
        .cloned()
        .collect()
}

fn collect_entrypoint_paths(
    origin: &str,
    parents: &BTreeMap<String, Option<String>>,
    graph: &CodeGraph,
) -> Vec<EntrypointPath> {
    let (shortest_page_paths, mut paths): (Vec<Vec<String>>, Vec<Vec<String>>) = parents
        .keys()
        .filter(|id| graph.entrypoints_by_id.contains_key(*id))
        .map(|id| trace_parent_chain(id, parents))
        .partition(|path| is_page_path(path, graph));

    if !shortest_page_paths.is_empty() {
        let backend_paths = collect_paths_through_backend_entries(origin, parents, graph);

        paths.extend(select_page_paths(shortest_page_paths, backend_paths, graph));
    }

    paths.sort_by(compare_paths);

    paths
        .into_iter()
        .filter_map(|path| build_entrypoint_path(path, graph))
        .collect()
}

fn collect_paths_through_backend_entries(
    origin: &str,
    parents: &BTreeMap<String, Option<String>>,
    graph: &CodeGraph,
) -> Vec<Vec<String>> {
    parents
        .keys()
        .filter(|id| is_backend_entry(id, graph))
        .flat_map(|backend_entry| {
            let lower_path = trace_parent_chain(backend_entry, parents);
            let upper_parents = walk_callers(backend_entry, origin, graph);

            upper_parents
                .keys()
                .filter(|id| is_page(id, graph))
                .map(|page| {
                    extend_upper_path(trace_parent_chain(page, &upper_parents), &lower_path)
                })
                .collect::<Vec<Vec<String>>>()
        })
        .collect()
}

fn select_page_paths(
    shortest_page_paths: Vec<Vec<String>>,
    backend_paths: Vec<Vec<String>>,
    graph: &CodeGraph,
) -> Vec<Vec<String>> {
    let frontend_only_paths = shortest_page_paths
        .into_iter()
        .filter(|path| !path.iter().any(|step| is_backend_entry(step, graph)));
    let mut ranked_paths_by_page: BTreeMap<String, BTreeSet<(usize, Vec<String>)>> =
        BTreeMap::new();

    for path in frontend_only_paths.chain(backend_paths) {
        let page = path.first().cloned().unwrap_or_default();

        ranked_paths_by_page
            .entry(page)
            .or_default()
            .insert((path.len(), path));
    }

    ranked_paths_by_page
        .into_values()
        .flat_map(|ranked_paths| {
            ranked_paths
                .into_iter()
                .take(MAX_PATHS_PER_PAGE)
                .map(|(_, path)| path)
        })
        .collect()
}

fn extend_upper_path(upper_path: Vec<String>, lower_path: &[String]) -> Vec<String> {
    let mut path = upper_path;

    path.extend(lower_path.iter().skip(1).cloned());

    path
}

fn compare_paths(left: &Vec<String>, right: &Vec<String>) -> Ordering {
    (left.first(), left.len(), left).cmp(&(right.first(), right.len(), right))
}

fn trace_parent_chain(id: &str, parents: &BTreeMap<String, Option<String>>) -> Vec<String> {
    let mut path = vec![id.to_owned()];
    let mut current = id.to_owned();

    while let Some(Some(next)) = parents.get(&current) {
        path.push(next.clone());
        current.clone_from(next);
    }

    path
}

fn is_page_path(path: &[String], graph: &CodeGraph) -> bool {
    path.first().is_some_and(|id| is_page(id, graph))
}

fn is_page(id: &str, graph: &CodeGraph) -> bool {
    graph
        .entrypoints_by_id
        .get(id)
        .is_some_and(|entrypoint| entrypoint.kind == EntrypointKind::Page)
}

fn is_backend_entry(id: &str, graph: &CodeGraph) -> bool {
    graph
        .entrypoints_by_id
        .get(id)
        .is_some_and(|entrypoint| entrypoint.kind != EntrypointKind::Page)
}

fn build_entrypoint_path(path: Vec<String>, graph: &CodeGraph) -> Option<EntrypointPath> {
    let id = path.first()?.clone();
    let entrypoint = graph.entrypoints_by_id.get(&id)?;
    let names = path
        .iter()
        .map(|step| graph.find_name(step).unwrap_or(step).to_owned())
        .collect();

    Some(EntrypointPath {
        id,
        kind: entrypoint.kind,
        route: entrypoint.route.clone(),
        path,
        names,
    })
}

fn collect_change_nodes(
    parents: &BTreeMap<String, Option<String>>,
    reached: &BTreeSet<String>,
    tables: &[TableImpact],
    graph: &CodeGraph,
) -> Vec<String> {
    let table_ids = tables
        .iter()
        .map(|table| format!("{TABLE_ID_PREFIX}{}", table.table));
    let db_set_ids = graph
        .db_sets_by_access
        .iter()
        .filter(|((symbol_id, _), _)| reached.contains(symbol_id))
        .map(|(_, db_set_id)| db_set_id.clone());
    let mut nodes: Vec<String> = parents
        .keys()
        .cloned()
        .chain(collect_table_paths(reached, graph))
        .chain(table_ids)
        .chain(db_set_ids)
        .collect();

    nodes.sort();
    nodes.dedup();

    nodes
}

fn collect_table_paths(reached: &BTreeSet<String>, graph: &CodeGraph) -> BTreeSet<String> {
    let mut on_path: BTreeSet<String> = reached
        .iter()
        .filter(|id| graph.sql_by_symbol.contains_key(*id))
        .cloned()
        .collect();
    let mut queue: VecDeque<String> = on_path.iter().cloned().collect();

    while let Some(current) = queue.pop_front() {
        let next_callers: Vec<String> = graph
            .callers
            .list_callers(&current)
            .iter()
            .filter(|caller| reached.contains(*caller) && !on_path.contains(*caller))
            .cloned()
            .collect();

        on_path.extend(next_callers.iter().cloned());
        queue.extend(next_callers);
    }

    on_path
}

#[must_use]
pub fn list_symbol_tables(id: &str, graph: &CodeGraph) -> Vec<TableImpact> {
    let own = BTreeSet::from([id.to_owned()]);

    collect_change_tables(&own, graph)
}

fn collect_change_tables(reached: &BTreeSet<String>, graph: &CodeGraph) -> Vec<TableImpact> {
    let impacts: Vec<TableImpact> = reached
        .iter()
        .filter_map(|id| graph.sql_by_symbol.get(id))
        .flatten()
        .flat_map(|sql| parse_aliased_accesses(sql, &graph.table_aliases))
        .map(convert_to_table_impact)
        .collect();

    merge_table_impacts(impacts.iter())
}

fn walk_callees(start: &str, graph: &CodeGraph) -> BTreeSet<String> {
    let mut reached = BTreeSet::from([start.to_owned()]);
    let mut queue = VecDeque::from([start.to_owned()]);

    while let Some(current) = queue.pop_front() {
        let next_callees: Vec<String> = graph
            .callees
            .list_callees(&current)
            .iter()
            .filter(|callee| !reached.contains(*callee))
            .cloned()
            .collect();

        let remaining_budget = MAX_REACHED_SYMBOLS.saturating_sub(reached.len());

        for callee in next_callees.into_iter().take(remaining_budget) {
            reached.insert(callee.clone());
            queue.push_back(callee);
        }
    }

    reached
}

fn convert_to_table_impact(access: TableAccess) -> TableImpact {
    TableImpact {
        table: access.table,
        operations: vec![access.operation],
        heuristic: access.heuristic,
    }
}

fn merge_table_impacts<'impact>(
    impacts: impl Iterator<Item = &'impact TableImpact>,
) -> Vec<TableImpact> {
    let mut merged: BTreeMap<String, (BTreeSet<SqlOperation>, bool)> = BTreeMap::new();

    for impact in impacts {
        let (operations, heuristic) = merged.entry(impact.table.clone()).or_default();

        operations.extend(impact.operations.iter().copied());
        *heuristic = *heuristic || impact.heuristic;
    }

    merged
        .into_iter()
        .map(|(table, (operations, heuristic))| TableImpact {
            table,
            operations: operations.into_iter().collect(),
            heuristic,
        })
        .collect()
}
