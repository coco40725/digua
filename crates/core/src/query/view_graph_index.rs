use crate::compare::ChangeKind;
use crate::graph::CodeGraph;
use crate::schema::{
    DbAccess, Edge, EdgeKind, EdgeResolution, ExtractorIdentity, SchemaTable, SchemaTableSource,
    Snapshot, Symbol,
};
use crate::trace::sql::collect_table_aliases;
use crate::view::{ViewData, ViewEdge, ViewEdgeKind, ViewNode};

/// 用 `ViewData` 裡 head 這邊的節點、程式之間的邊和 SQL 組回可以查詢的圖；
/// 刪掉的 symbol 和只在 base 才有的邊不算。
#[must_use]
pub fn build_view_graph_index(view: &ViewData) -> CodeGraph {
    let snapshot = Snapshot {
        schema_version: 1,
        revision: view.head.clone(),
        extractor: ExtractorIdentity {
            id: "view-data".to_owned(),
            version: view.version.to_string(),
        },
        projects: view.coverage.projects.clone(),
        type_declarations: Vec::new(),
        symbols: view
            .nodes
            .iter()
            .filter_map(|node| convert_node(node, view))
            .collect(),
        edges: view.edges.iter().filter_map(convert_edge).collect(),
        db_access: view.nodes.iter().flat_map(list_node_access).collect(),
        unresolved: Vec::new(),
        outbound_requests: Vec::new(),
        external_calls: Vec::new(),
        schema_tables: list_code_tables(&view.schema),
        graphql_fields: Vec::new(),
        database_kinds: Vec::new(),
        boundary_configs: Vec::new(),
        dispatches: view.dispatches.clone(),
        channel_touches: Vec::new(),
        test_cases: Vec::new(),
        entity_changes: Vec::new(),
        entity_saves: Vec::new(),
    };

    let mut graph = CodeGraph::new(&snapshot);

    graph.table_aliases = collect_table_aliases(&[&snapshot]);

    graph
}

fn list_code_tables(schema: &[SchemaTable]) -> Vec<SchemaTable> {
    schema
        .iter()
        .filter(|table| {
            matches!(
                table.source,
                SchemaTableSource::EfCore | SchemaTableSource::EntityAttribute
            )
        })
        .cloned()
        .collect()
}

fn convert_node(node: &ViewNode, view: &ViewData) -> Option<Symbol> {
    let kind = node.kind?;
    let location = node.location.clone()?;

    (node.change != Some(ChangeKind::Removed)).then(|| Symbol {
        id: node.id.clone(),
        kind,
        name: node.name.clone(),
        location,
        body_hash: String::new(),
        entrypoint: node.entrypoint.clone(),
        doc: view.docs.get(&node.id).cloned(),
    })
}

fn convert_edge(edge: &ViewEdge) -> Option<Edge> {
    let kind = convert_edge_kind(edge.kind)?;

    (!edge.from_base).then(|| Edge {
        from: edge.from.clone(),
        to: edge.to.clone(),
        kind,
        resolution: EdgeResolution::Exact,
        evidence: None,
    })
}

fn convert_edge_kind(kind: ViewEdgeKind) -> Option<EdgeKind> {
    match kind {
        ViewEdgeKind::Calls => Some(EdgeKind::Calls),
        ViewEdgeKind::References => Some(EdgeKind::References),
        ViewEdgeKind::Implements => Some(EdgeKind::Implements),
        ViewEdgeKind::Overrides => Some(EdgeKind::Overrides),
        ViewEdgeKind::Renders => Some(EdgeKind::Renders),
        ViewEdgeKind::Requests => Some(EdgeKind::Requests),
        ViewEdgeKind::Reads
        | ViewEdgeKind::Writes
        | ViewEdgeKind::Maps
        | ViewEdgeKind::External
        | ViewEdgeKind::Runs => None,
    }
}

fn list_node_access(node: &ViewNode) -> Vec<DbAccess> {
    node.sql
        .iter()
        .map(|statement| DbAccess {
            from: node.id.clone(),
            sql: statement.sql.clone(),
            connection_hint: None,
            evidence: None,
            via: statement.via.clone(),
            database: None,
            held_by: Vec::new(),
        })
        .collect()
}
