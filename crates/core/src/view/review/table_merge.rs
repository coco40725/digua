use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet};

use crate::trace::sql::SqlOperation;
use crate::trace::{TABLE_ID_PREFIX, TableImpact};
use crate::view::{ViewEdge, ViewEdgeKind, compare_text};

/// 同一張表的操作合成一筆，寫入的表排前面，其他照表名排。
#[must_use]
pub fn merge_tables(tables: &[TableImpact]) -> Vec<TableImpact> {
    let mut order: Vec<String> = Vec::new();
    let mut merged_by_table: BTreeMap<String, (BTreeSet<SqlOperation>, bool)> = BTreeMap::new();

    for table in tables {
        if !merged_by_table.contains_key(&table.table) {
            order.push(table.table.clone());
        }

        let (operations, heuristic) = merged_by_table.entry(table.table.clone()).or_default();

        operations.extend(table.operations.iter().copied());
        *heuristic = *heuristic || table.heuristic;
    }

    let mut merged: Vec<TableImpact> = order
        .into_iter()
        .filter_map(|table| {
            let (operations, heuristic) = merged_by_table.remove(&table)?;

            Some(TableImpact {
                table,
                operations: operations.into_iter().collect(),
                heuristic,
            })
        })
        .collect();

    merged.sort_by(compare_tables);

    merged
}

fn compare_tables(left: &TableImpact, right: &TableImpact) -> Ordering {
    is_written_table(right)
        .cmp(&is_written_table(left))
        .then_with(|| compare_text(&left.table, &right.table))
}

/// 這張表有沒有被寫入：新增、修改、刪除都算。
#[must_use]
pub fn is_written_table(table: &TableImpact) -> bool {
    table.operations.iter().any(|operation| {
        matches!(
            operation,
            SqlOperation::Insert | SqlOperation::Update | SqlOperation::Delete
        )
    })
}

/// 從路徑上的邊看出碰到哪些表：寫入或經過寫入的 `DbSet` 對應過去的算修改，其他算讀取。
#[must_use]
pub fn list_edge_tables(edges: &[&ViewEdge]) -> Vec<TableImpact> {
    let written_targets: BTreeSet<&str> = edges
        .iter()
        .filter(|edge| edge.kind == ViewEdgeKind::Writes)
        .map(|edge| edge.to.as_str())
        .collect();

    edges
        .iter()
        .filter_map(|edge| {
            let table = edge.to.strip_prefix(TABLE_ID_PREFIX)?;
            let is_write = edge.kind == ViewEdgeKind::Writes
                || (edge.kind == ViewEdgeKind::Maps
                    && written_targets.contains(edge.from.as_str()));
            let operation = if is_write {
                SqlOperation::Update
            } else {
                SqlOperation::Select
            };

            Some(TableImpact {
                table: table.to_owned(),
                operations: vec![operation],
                heuristic: false,
            })
        })
        .collect()
}
