use serde::Serialize;

use crate::extension::ReportExtensions;
use crate::impact::{ChangeTrace, ImpactGraph, TableImpact};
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
    #[serde(flatten)]
    pub extensions: ReportExtensions,
}
