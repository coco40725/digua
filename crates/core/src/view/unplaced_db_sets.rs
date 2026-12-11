use crate::graph::CodeGraph;
use crate::graph::TableAliases;
use crate::schema::ProjectEntry;
use crate::trace::sql::{SqlOperation, parse_aliased_accesses};
use crate::trace::{GraphEdge, GraphEdgeKind, TABLE_ID_PREFIX};
use crate::view::architecture::{MemberPlacement, ProjectLookup, TypeIndex};

/// 經過的 `DbSet` 不屬於任何已知專案時，地圖上放不下它，改從送出 SQL 的 symbol 直接讀寫表的邊。
#[must_use]
pub fn list_unplaced_db_set_edges(head: &CodeGraph, projects: &[ProjectEntry]) -> Vec<GraphEdge> {
    let project_lookups: Vec<ProjectLookup> = projects.iter().map(ProjectLookup::new).collect();
    let types = TypeIndex::default();

    head.db_sets_by_access
        .iter()
        .filter(|(_, db_set_id)| {
            MemberPlacement::locate(db_set_id, None, (&project_lookups, &types)).is_none()
        })
        .flat_map(|((symbol_id, sql), _)| {
            list_direct_table_edges(symbol_id, sql, &head.table_aliases)
        })
        .collect()
}

fn list_direct_table_edges(
    symbol_id: &str,
    sql: &str,
    table_aliases: &TableAliases,
) -> Vec<GraphEdge> {
    parse_aliased_accesses(sql, table_aliases)
        .into_iter()
        .map(|access| GraphEdge {
            from: symbol_id.to_owned(),
            to: format!("{TABLE_ID_PREFIX}{}", access.table),
            kind: if access.operation == SqlOperation::Select {
                GraphEdgeKind::Reads
            } else {
                GraphEdgeKind::Writes
            },
        })
        .collect()
}
