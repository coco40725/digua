use std::collections::BTreeSet;

use serde::Serialize;

use crate::extension::ReportExtensions;
use crate::impact::{BackendTree, ChangeTrace, ImpactGraph, PageRoute, TableImpact, TouchedPath};
use crate::schema::ProjectEntry;

/// 一次分析的結果：改動追到的入口與表、追不到入口的改動、涵蓋的專案與請求、影響圖，以及 viewer 的補充資料。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ImpactReport {
    pub base: String,
    pub head: String,
    pub projects: Vec<ProjectEntry>,
    pub changes: Vec<ChangeTrace>,
    pub unreached: Vec<String>,
    pub tables: Vec<TableImpact>,
    pub unresolved_count: usize,
    pub request_target_count: usize,
    pub unmatched_request_targets: Vec<String>,
    pub graph: ImpactGraph,
    pub page_routes: Vec<PageRoute>,
    pub backend_trees: Vec<BackendTree>,
    pub touched_paths: Vec<TouchedPath>,
    #[serde(flatten)]
    pub extensions: ReportExtensions,
}

impl ImpactReport {
    /// 改動本身、改動走到入口的路徑、影響圖上的節點；viewer 只會用到這些 symbol 的說明。
    #[must_use]
    pub fn traced_symbols(&self) -> BTreeSet<String> {
        let path_steps = self
            .changes
            .iter()
            .flat_map(|change| &change.entrypoints)
            .flat_map(|entrypoint| &entrypoint.path);
        let graph_nodes = self.graph.nodes.iter().map(|node| &node.id);

        self.changes
            .iter()
            .map(|change| &change.id)
            .chain(path_steps)
            .chain(graph_nodes)
            .cloned()
            .collect()
    }
}
