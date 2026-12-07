use serde::Serialize;

use crate::impact::{ChangeTrace, ImpactGraph, TableImpact};
use crate::schema::ProjectEntry;

/// 一次分析的結果：每個改動追到的入口與碰到的表、追不到入口的改動、分析涵蓋的專案與前端請求、畫圖用的影響圖。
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
}
