mod callee_index;
mod caller_index;
mod change_trace;
mod entrypoint_path;
mod impact_report;
mod table_impact;

pub use callee_index::CalleeIndex;
pub use caller_index::CallerIndex;
pub use change_trace::ChangeTrace;
pub use entrypoint_path::EntrypointPath;
pub use impact_report::ImpactReport;
pub use table_impact::TableImpact;

use std::collections::{BTreeMap, BTreeSet, VecDeque};

use crate::compare::{ChangeKind, SymbolChange, compare_snapshots};
use crate::link::{LinkedRequests, link_requests};
use crate::schema::{Edge, Entrypoint, Snapshot, SymbolKind};
use crate::sql::{SqlOperation, TableAccess, parse_table_accesses};

const MAX_REACHED_SYMBOLS: usize = 5000;

struct TracedGraph {
    symbols_by_id: BTreeMap<String, (String, SymbolKind)>,
    callers: CallerIndex,
    callees: CalleeIndex,
    entrypoints_by_id: BTreeMap<String, Entrypoint>,
    sql_by_symbol: BTreeMap<String, Vec<String>>,
    linked_requests: LinkedRequests,
}

#[must_use]
pub fn trace_impact(base: &Snapshot, head: &Snapshot) -> ImpactReport {
    let base_graph = build_traced_graph(base);
    let head_graph = build_traced_graph(head);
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
    }
}

fn build_traced_graph(snapshot: &Snapshot) -> TracedGraph {
    let entrypoints_by_id = snapshot
        .symbols
        .iter()
        .filter_map(|symbol| Some((symbol.id.clone(), symbol.entrypoint.clone()?)))
        .collect();

    let mut sql_by_symbol: BTreeMap<String, Vec<String>> = BTreeMap::new();

    for access in &snapshot.db_access {
        sql_by_symbol
            .entry(access.from.clone())
            .or_default()
            .push(access.sql.clone());
    }

    let symbols_by_id = snapshot
        .symbols
        .iter()
        .map(|symbol| (symbol.id.clone(), (symbol.name.clone(), symbol.kind)))
        .collect();
    let linked_requests = link_requests(snapshot);
    let edges: Vec<Edge> = snapshot
        .edges
        .iter()
        .chain(&linked_requests.edges)
        .cloned()
        .collect();

    TracedGraph {
        symbols_by_id,
        callers: CallerIndex::new(&edges),
        callees: CalleeIndex::new(&edges),
        entrypoints_by_id,
        sql_by_symbol,
        linked_requests,
    }
}

fn trace_change(
    change: &SymbolChange,
    base_graph: &TracedGraph,
    head_graph: &TracedGraph,
) -> ChangeTrace {
    let graph = if change.change == ChangeKind::Removed {
        base_graph
    } else {
        head_graph
    };
    let parents = walk_callers(&change.id, graph);
    let entrypoints = parents
        .keys()
        .filter_map(|id| build_entrypoint_path(id, &parents, graph))
        .collect();

    let tables = collect_change_tables(&change.id, graph);
    let symbol = graph.symbols_by_id.get(&change.id);

    ChangeTrace {
        id: change.id.clone(),
        name: symbol.map_or_else(|| change.id.clone(), |(name, _)| name.clone()),
        kind: symbol.map(|(_, kind)| *kind),
        change: change.change,
        entrypoints,
        tables,
    }
}

fn walk_callers(start: &str, graph: &TracedGraph) -> BTreeMap<String, Option<String>> {
    let mut parents: BTreeMap<String, Option<String>> = BTreeMap::from([(start.to_owned(), None)]);
    let mut queue = VecDeque::from([start.to_owned()]);

    while let Some(current) = queue.pop_front() {
        let next_callers = collect_unvisited_callers(&current, start, graph, &parents);

        for caller in next_callers {
            parents.insert(caller.clone(), Some(current.clone()));
            queue.push_back(caller);
        }
    }

    parents
}

fn collect_unvisited_callers(
    current: &str,
    start: &str,
    graph: &TracedGraph,
    parents: &BTreeMap<String, Option<String>>,
) -> Vec<String> {
    let is_passed_entrypoint = current != start && graph.entrypoints_by_id.contains_key(current);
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

fn build_entrypoint_path(
    id: &str,
    parents: &BTreeMap<String, Option<String>>,
    graph: &TracedGraph,
) -> Option<EntrypointPath> {
    let entrypoint = graph.entrypoints_by_id.get(id)?;
    let mut path = vec![id.to_owned()];
    let mut current = id.to_owned();

    while let Some(Some(next)) = parents.get(&current) {
        path.push(next.clone());
        current.clone_from(next);
    }

    let names = path
        .iter()
        .map(|step| {
            graph
                .symbols_by_id
                .get(step)
                .map_or_else(|| step.clone(), |(name, _)| name.clone())
        })
        .collect();

    Some(EntrypointPath {
        id: id.to_owned(),
        kind: entrypoint.kind,
        route: entrypoint.route.clone(),
        path,
        names,
    })
}

fn collect_change_tables(start: &str, graph: &TracedGraph) -> Vec<TableImpact> {
    let reached = walk_callees(start, graph);
    let impacts: Vec<TableImpact> = reached
        .iter()
        .filter_map(|id| graph.sql_by_symbol.get(id))
        .flatten()
        .flat_map(|sql| parse_table_accesses(sql))
        .map(convert_to_table_impact)
        .collect();

    merge_table_impacts(impacts.iter())
}

fn walk_callees(start: &str, graph: &TracedGraph) -> BTreeSet<String> {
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
