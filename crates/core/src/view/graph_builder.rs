use std::collections::{BTreeMap, BTreeSet};

use crate::compare::ChangeKind;
use crate::graph::CodeGraph;
use crate::schema::{ExternalCall, ExternalCallKind, Symbol};
use crate::trace::{
    GraphEdge, GraphEdgeKind, GraphNode, ImpactReport, NodeLayer, TABLE_ID_PREFIX,
    build_table_edges, classify_layer, convert_edge_kind, create_db_set_node,
};
use crate::view::{
    CardIdentity, NodeSql, ViewCard, ViewEdge, ViewEdgeKind, ViewGraph, ViewNode, ViewRegion,
    format_member_name, list_unplaced_db_set_edges,
};

const EXTERNAL_PREFIX: &str = "external:";
const FRONTEND_PREFIX: &str = "ts:";
const ROUTE_PREFIX: &str = "route:";

/// 改動碰到的下游：key 是改過的 symbol，值是它改到的行碰得到的目標。
pub type ChangeReach = BTreeMap<String, Vec<String>>;

/// 組出 `ViewData` 的圖：head 的每個 symbol 和每條邊、表與 `DbSet` 的讀寫、外部呼叫，
/// 再加上報告裡從 base 找到的節點和邊。
#[must_use]
pub fn build_view_graph(
    report: &ImpactReport,
    (base, head): (&CodeGraph, &CodeGraph),
    external_calls: &[ExternalCall],
    change_reach: &ChangeReach,
) -> ViewGraph {
    let edges = collect_edges(report, head, external_calls, change_reach);
    let node_ids = collect_node_ids(report, head, &edges);
    let changes_by_id: BTreeMap<&str, ChangeKind> = report
        .changes
        .iter()
        .map(|change| (change.id.as_str(), change.change))
        .collect();
    let nodes: Vec<ViewNode> = node_ids
        .iter()
        .map(|id| build_node(id, &changes_by_id, (base, head)))
        .collect();
    let cards = collect_cards(&nodes, external_calls);

    ViewGraph::new(nodes, edges.into_values().collect(), cards)
}

fn collect_edges(
    report: &ImpactReport,
    head: &CodeGraph,
    external_calls: &[ExternalCall],
    change_reach: &ChangeReach,
) -> BTreeMap<String, ViewEdge> {
    let code_edges = head.edges.iter().map(|edge| GraphEdge {
        from: edge.from.clone(),
        to: edge.to.clone(),
        kind: convert_edge_kind(edge.kind),
    });
    let table_edges = head
        .sql_by_symbol
        .iter()
        .flat_map(|(id, statements)| build_table_edges(id, statements, head));
    let direct_table_edges = list_unplaced_db_set_edges(head, &report.projects);
    let head_edges = code_edges
        .chain(table_edges)
        .chain(direct_table_edges)
        .map(|edge| create_view_edge(&edge, change_reach));
    let running_edges = list_running_edges(report).map(|edge| create_view_edge(edge, change_reach));
    let external_edges = external_calls.iter().map(|call| {
        ViewEdge::new(
            &call.from,
            &format!("{EXTERNAL_PREFIX}{}", call.service),
            ViewEdgeKind::External,
        )
    });
    let mut edges_by_id: BTreeMap<String, ViewEdge> = head_edges
        .chain(running_edges)
        .chain(external_edges)
        .map(|edge| (edge.id.clone(), edge))
        .collect();

    for edge in list_report_edges(report) {
        let mut view_edge = create_view_edge(&edge, change_reach);

        view_edge.from_base = true;
        edges_by_id.entry(view_edge.id.clone()).or_insert(view_edge);
    }

    edges_by_id
}

fn list_running_edges(report: &ImpactReport) -> impl Iterator<Item = &GraphEdge> {
    report
        .backend_trees
        .iter()
        .flat_map(|tree| &tree.edges)
        .filter(|edge| edge.kind == GraphEdgeKind::Runs)
}

fn list_report_edges(report: &ImpactReport) -> Vec<GraphEdge> {
    let tree_edges = report.backend_trees.iter().flat_map(|tree| &tree.edges);
    let path_edges = report
        .touched_paths
        .iter()
        .flat_map(|path| path.frontend_edges.iter().chain(&path.backend_edges));

    report
        .graph
        .edges
        .iter()
        .chain(tree_edges)
        .chain(path_edges)
        .cloned()
        .collect()
}

fn create_view_edge(edge: &GraphEdge, change_reach: &ChangeReach) -> ViewEdge {
    let mut view_edge = ViewEdge::new(&edge.from, &edge.to, edge.kind.into());

    view_edge.off_change = change_reach
        .get(&edge.from)
        .is_some_and(|reached| !reached.contains(&edge.to));

    view_edge
}

fn collect_node_ids(
    report: &ImpactReport,
    head: &CodeGraph,
    edges: &BTreeMap<String, ViewEdge>,
) -> BTreeSet<String> {
    let edge_ends = edges
        .values()
        .flat_map(|edge| [edge.from.clone(), edge.to.clone()]);
    let path_ids = report.touched_paths.iter().flat_map(|path| {
        path.change_ids
            .iter()
            .chain(&path.entry_ids)
            .chain(&path.page_id)
            .cloned()
    });
    let change_ids = report.changes.iter().map(|change| change.id.clone());
    let graph_ids = report.graph.nodes.iter().map(|node| node.id.clone());

    head.symbols_by_id
        .keys()
        .cloned()
        .chain(edge_ends)
        .chain(path_ids)
        .chain(change_ids)
        .chain(graph_ids)
        .collect()
}

fn build_node(
    id: &str,
    changes_by_id: &BTreeMap<&str, ChangeKind>,
    (base, head): (&CodeGraph, &CodeGraph),
) -> ViewNode {
    let graph_node = find_graph_node(id, (base, head));
    let mut node = convert_graph_node(graph_node);

    node.change = changes_by_id.get(id).copied();
    node.sql = list_node_sql(id, head);

    node
}

fn find_graph_node(id: &str, (base, head): (&CodeGraph, &CodeGraph)) -> GraphNode {
    if let Some(table) = id.strip_prefix(TABLE_ID_PREFIX) {
        return create_plain_node(id, table, NodeLayer::Table);
    }

    if let Some(service) = id.strip_prefix(EXTERNAL_PREFIX) {
        return create_plain_node(id, service, NodeLayer::External);
    }

    if let Some(symbol) = head.symbols_by_id.get(id) {
        return create_symbol_node(symbol);
    }

    if head.is_db_set(id) || base.is_db_set(id) {
        return create_db_set_node(id);
    }

    let symbol_node = base.symbols_by_id.get(id).map(create_symbol_node);

    symbol_node.unwrap_or_else(|| create_plain_node(id, id, classify_bare_layer(id)))
}

fn classify_bare_layer(id: &str) -> NodeLayer {
    if id.starts_with(FRONTEND_PREFIX) || id.starts_with(ROUTE_PREFIX) {
        NodeLayer::Frontend
    } else {
        NodeLayer::Backend
    }
}

fn create_plain_node(id: &str, name: &str, layer: NodeLayer) -> GraphNode {
    GraphNode {
        id: id.to_owned(),
        name: name.to_owned(),
        layer,
        kind: None,
        location: None,
        entrypoint: None,
        change: None,
    }
}

fn create_symbol_node(symbol: &Symbol) -> GraphNode {
    GraphNode {
        id: symbol.id.clone(),
        name: symbol.name.clone(),
        layer: classify_layer(symbol),
        kind: Some(symbol.kind),
        location: Some(symbol.location.clone()),
        entrypoint: symbol.entrypoint.clone(),
        change: None,
    }
}

fn convert_graph_node(graph_node: GraphNode) -> ViewNode {
    let title_hint = graph_node
        .entrypoint
        .as_ref()
        .filter(|_| graph_node.layer == NodeLayer::Page)
        .map_or(graph_node.name.as_str(), |entrypoint| {
            entrypoint.route.as_str()
        });
    let card = CardIdentity::resolve(&graph_node.id, graph_node.layer, title_hint);
    let member = describe_member(&graph_node);

    ViewNode {
        member,
        card: card.key,
        id: graph_node.id,
        name: graph_node.name,
        layer: graph_node.layer,
        kind: graph_node.kind,
        location: graph_node.location,
        entrypoint: graph_node.entrypoint,
        change: graph_node.change,
        sql: Vec::new(),
    }
}

fn describe_member(graph_node: &GraphNode) -> String {
    match graph_node.layer {
        NodeLayer::Table | NodeLayer::External => graph_node.name.clone(),
        _ => format_member_name(&graph_node.id, &graph_node.name),
    }
}

fn list_node_sql(id: &str, head: &CodeGraph) -> Vec<NodeSql> {
    let statements = head.sql_by_symbol.get(id).map_or(&[][..], Vec::as_slice);

    statements
        .iter()
        .map(|sql| NodeSql {
            sql: sql.clone(),
            via: head.find_db_set(id, sql).map(str::to_owned),
        })
        .collect()
}

fn collect_cards(nodes: &[ViewNode], external_calls: &[ExternalCall]) -> Vec<ViewCard> {
    let service_regions = map_service_regions(external_calls);
    let mut cards_by_key: BTreeMap<String, ViewCard> = BTreeMap::new();

    for node in nodes {
        if cards_by_key.contains_key(&node.card) {
            continue;
        }

        let card = create_card(node, &service_regions);

        cards_by_key.insert(card.key.clone(), card);
    }

    cards_by_key.into_values().collect()
}

fn create_card(node: &ViewNode, service_regions: &BTreeMap<String, ViewRegion>) -> ViewCard {
    let title_hint = node
        .entrypoint
        .as_ref()
        .filter(|_| node.layer == NodeLayer::Page)
        .map_or(node.name.as_str(), |entrypoint| entrypoint.route.as_str());
    let identity = CardIdentity::resolve(&node.id, node.layer, title_hint);
    let region = service_regions
        .get(&node.id)
        .copied()
        .unwrap_or_else(|| classify_region(node.layer));

    ViewCard {
        key: identity.key,
        kind: identity.kind,
        title: identity.title,
        region,
    }
}

fn map_service_regions(external_calls: &[ExternalCall]) -> BTreeMap<String, ViewRegion> {
    external_calls
        .iter()
        .map(|call| {
            let region = if call.kind == ExternalCallKind::Search {
                ViewRegion::Database
            } else {
                ViewRegion::External
            };

            (format!("{EXTERNAL_PREFIX}{}", call.service), region)
        })
        .collect()
}

/// 節點在哪一層決定它的卡畫在哪一區。
#[must_use]
pub fn classify_region(layer: NodeLayer) -> ViewRegion {
    match layer {
        NodeLayer::Page | NodeLayer::Frontend | NodeLayer::Request => ViewRegion::Frontend,
        NodeLayer::BackendEntry | NodeLayer::Backend => ViewRegion::Backend,
        NodeLayer::Table => ViewRegion::Database,
        NodeLayer::External => ViewRegion::External,
    }
}
