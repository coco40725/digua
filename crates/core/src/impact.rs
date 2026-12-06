mod caller_index;
mod change_trace;
mod entrypoint_path;
mod impact_report;

pub use caller_index::CallerIndex;
pub use change_trace::ChangeTrace;
pub use entrypoint_path::EntrypointPath;
pub use impact_report::ImpactReport;

use std::collections::{BTreeMap, VecDeque};

use crate::compare::{ChangeKind, SymbolChange, compare_snapshots};
use crate::schema::{Entrypoint, Snapshot};

struct TracedGraph {
    callers: CallerIndex,
    entrypoints_by_id: BTreeMap<String, Entrypoint>,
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

    ImpactReport {
        base: base.revision.clone(),
        head: head.revision.clone(),
        projects: head.projects.clone(),
        changes,
        unreached,
        unresolved_count: head.unresolved.len(),
    }
}

fn build_traced_graph(snapshot: &Snapshot) -> TracedGraph {
    let entrypoints_by_id = snapshot
        .symbols
        .iter()
        .filter_map(|symbol| Some((symbol.id.clone(), symbol.entrypoint.clone()?)))
        .collect();

    TracedGraph {
        callers: CallerIndex::new(snapshot),
        entrypoints_by_id,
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

    ChangeTrace {
        id: change.id.clone(),
        change: change.change,
        entrypoints,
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
    if current != start && graph.entrypoints_by_id.contains_key(current) {
        return Vec::new();
    }

    graph
        .callers
        .list_callers(current)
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

    Some(EntrypointPath {
        id: id.to_owned(),
        kind: entrypoint.kind,
        route: entrypoint.route.clone(),
        path,
    })
}
