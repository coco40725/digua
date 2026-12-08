use std::collections::{BTreeMap, BTreeSet};

use serde::Serialize;

use crate::compare::ChangeKind;
use crate::impact::traced_graph::TracedGraph;
use crate::impact::{ChangeTrace, GraphEdge, GraphEdgeKind, GraphNode, NodeLayer};
use crate::schema::{EdgeKind, EntrypointKind, Symbol, SymbolKind};
use crate::sql::{SqlOperation, parse_table_accesses};

/// 所有改動的影響子圖合在一起：給 HTML 報告畫圖用；節點太多時截斷。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Default)]
pub struct ImpactGraph {
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
    pub truncated: bool,
}

pub const TABLE_ID_PREFIX: &str = "table:";

const MAX_GRAPH_NODES: usize = 3000;
const FRONTEND_ID_PREFIX: &str = "ts:";

impl ImpactGraph {
    #[must_use]
    pub fn new(
        changes: &[ChangeTrace],
        touched_nodes: &BTreeSet<String>,
        base: &TracedGraph,
        head: &TracedGraph,
    ) -> Self {
        let all_ids = list_graph_ids(changes, touched_nodes);
        let changes_by_id: BTreeMap<&str, ChangeKind> = changes
            .iter()
            .map(|change| (change.id.as_str(), change.change))
            .collect();
        let kept_ids: BTreeSet<&str> = all_ids.iter().copied().take(MAX_GRAPH_NODES).collect();
        let nodes: Vec<GraphNode> = kept_ids
            .iter()
            .filter_map(|id| build_node(id, &changes_by_id, base, head))
            .collect();
        let node_ids: BTreeSet<&str> = nodes.iter().map(|node| node.id.as_str()).collect();
        let mut edges: Vec<GraphEdge> = [head, base]
            .iter()
            .flat_map(|graph| collect_graph_edges(&node_ids, graph))
            .collect();

        edges.sort();
        edges.dedup();

        Self {
            nodes,
            edges,
            truncated: all_ids.len() > kept_ids.len(),
        }
    }
}

fn list_graph_ids<'ids>(
    changes: &'ids [ChangeTrace],
    touched_nodes: &'ids BTreeSet<String>,
) -> Vec<&'ids str> {
    let touched_ids: BTreeSet<&str> = touched_nodes.iter().map(String::as_str).collect();
    let change_ids: BTreeSet<&str> = changes
        .iter()
        .flat_map(|change| change.nodes.iter().map(String::as_str))
        .collect();
    let other_ids = change_ids.difference(&touched_ids).copied();

    touched_ids.iter().copied().chain(other_ids).collect()
}

fn build_node(
    id: &str,
    changes_by_id: &BTreeMap<&str, ChangeKind>,
    base: &TracedGraph,
    head: &TracedGraph,
) -> Option<GraphNode> {
    if let Some(table) = id.strip_prefix(TABLE_ID_PREFIX) {
        return Some(GraphNode {
            id: id.to_owned(),
            name: table.to_owned(),
            layer: NodeLayer::Table,
            kind: None,
            location: None,
            entrypoint: None,
            change: None,
        });
    }

    let symbol = head
        .symbols_by_id
        .get(id)
        .or_else(|| base.symbols_by_id.get(id))?;

    Some(GraphNode {
        id: id.to_owned(),
        name: symbol.name.clone(),
        layer: classify_layer(symbol),
        kind: Some(symbol.kind),
        location: Some(symbol.location.clone()),
        entrypoint: symbol.entrypoint.clone(),
        change: changes_by_id.get(id).copied(),
    })
}

pub(crate) fn is_frontend_id(id: &str) -> bool {
    id.starts_with(FRONTEND_ID_PREFIX)
}

fn classify_layer(symbol: &Symbol) -> NodeLayer {
    let is_frontend = is_frontend_id(&symbol.id);

    match (&symbol.entrypoint, symbol.kind) {
        (Some(entrypoint), _) if entrypoint.kind == EntrypointKind::Page => NodeLayer::Page,
        (Some(_), _) => NodeLayer::BackendEntry,
        (None, SymbolKind::Operation) => NodeLayer::Request,
        _ if is_frontend => NodeLayer::Frontend,
        _ => NodeLayer::Backend,
    }
}

fn collect_graph_edges(kept_ids: &BTreeSet<&str>, graph: &TracedGraph) -> Vec<GraphEdge> {
    let symbol_edges = graph
        .edges
        .iter()
        .filter(|edge| kept_ids.contains(edge.from.as_str()) && kept_ids.contains(edge.to.as_str()))
        .map(|edge| GraphEdge {
            from: edge.from.clone(),
            to: edge.to.clone(),
            kind: convert_edge_kind(edge.kind),
        });
    let table_edges = graph
        .sql_by_symbol
        .iter()
        .filter(|(id, _)| kept_ids.contains(id.as_str()))
        .flat_map(|(id, statements)| collect_table_edges(id, statements, kept_ids));

    symbol_edges.chain(table_edges).collect()
}

fn collect_table_edges(
    id: &str,
    statements: &[String],
    kept_ids: &BTreeSet<&str>,
) -> Vec<GraphEdge> {
    build_table_edges(id, statements)
        .into_iter()
        .filter(|edge| kept_ids.contains(edge.to.as_str()))
        .collect()
}

pub(crate) fn build_table_edges(id: &str, statements: &[String]) -> Vec<GraphEdge> {
    statements
        .iter()
        .flat_map(|sql| parse_table_accesses(sql))
        .map(|access| GraphEdge {
            from: id.to_owned(),
            to: format!("{TABLE_ID_PREFIX}{}", access.table),
            kind: if access.operation == SqlOperation::Select {
                GraphEdgeKind::Reads
            } else {
                GraphEdgeKind::Writes
            },
        })
        .collect()
}

pub(crate) fn convert_edge_kind(kind: EdgeKind) -> GraphEdgeKind {
    match kind {
        EdgeKind::Calls => GraphEdgeKind::Calls,
        EdgeKind::Implements => GraphEdgeKind::Implements,
        EdgeKind::Overrides => GraphEdgeKind::Overrides,
        EdgeKind::Renders => GraphEdgeKind::Renders,
        EdgeKind::Requests => GraphEdgeKind::Requests,
    }
}
