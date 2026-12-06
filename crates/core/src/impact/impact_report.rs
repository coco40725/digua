use serde::Serialize;

use crate::impact::ChangeTrace;
use crate::schema::ProjectEntry;

/// 一次分析的結果：每個改動追到的入口、追不到入口的改動、分析涵蓋的專案。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ImpactReport {
    pub base: String,
    pub head: String,
    pub projects: Vec<ProjectEntry>,
    pub changes: Vec<ChangeTrace>,
    pub unreached: Vec<String>,
    pub unresolved_count: usize,
}
