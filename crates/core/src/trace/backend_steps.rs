use std::collections::BTreeMap;

use crate::graph::{CodeGraph, DispatchedCalls};
use crate::schema::{Dispatch, EdgeKind};
use crate::trace::impact_graph::is_frontend_id;
use crate::trace::route_trace::{EdgesBySource, convert_graph_edge, group_edges_by_source};
use crate::trace::{BackendStep, GraphEdge, GraphEdgeKind};

/// 後端每個方法往下一步的線；extractor 知道實際跑到誰的呼叫，介面那條線留著但不往下走，改走實際執行的成員。
pub struct BackendSteps<'graph> {
    edges_by_source: EdgesBySource<'graph>,
    dispatches_by_source: BTreeMap<&'graph str, Vec<&'graph Dispatch>>,
    dispatched_calls: DispatchedCalls,
}

impl<'graph> BackendSteps<'graph> {
    pub fn new(graph: &'graph CodeGraph) -> Self {
        let mut dispatches_by_source: BTreeMap<&str, Vec<&Dispatch>> = BTreeMap::new();

        for dispatch in &graph.dispatches {
            dispatches_by_source
                .entry(dispatch.from.as_str())
                .or_default()
                .push(dispatch);
        }

        Self {
            edges_by_source: group_edges_by_source(&graph.edges),
            dispatches_by_source,
            dispatched_calls: DispatchedCalls::new(&graph.dispatches),
        }
    }

    pub fn list_steps(&self, current: &str) -> Vec<BackendStep> {
        let code_steps = self
            .edges_by_source
            .get(current)
            .into_iter()
            .flatten()
            .filter(|edge| edge.kind != EdgeKind::Requests && !is_frontend_id(&edge.to))
            .map(|edge| BackendStep {
                edge: convert_graph_edge(edge),
                is_followed: !self.dispatched_calls.is_replaced(edge),
            });
        let running_steps = self
            .dispatches_by_source
            .get(current)
            .into_iter()
            .flatten()
            .map(|dispatch| BackendStep {
                edge: create_running_edge(dispatch),
                is_followed: true,
            });

        code_steps.chain(running_steps).collect()
    }
}

fn create_running_edge(dispatch: &Dispatch) -> GraphEdge {
    GraphEdge {
        from: dispatch.from.clone(),
        to: dispatch.to.clone(),
        kind: GraphEdgeKind::Runs,
    }
}
