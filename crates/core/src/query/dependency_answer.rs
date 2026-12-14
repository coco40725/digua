use serde::Serialize;

use crate::query::LevelUnitAnswer;
use crate::view::architecture::{
    BoundaryConfigSummary, BoundaryRuleSummary, CycleBreak, DependencyEdge, DependencyUnit,
    ExternalGroup,
};

/// 相依地圖一層的回答：展開的單元、這層的單元與排法、線另一端的單元與外部群組、這層所有的線、
/// 循環與解開它的線、違反邊界規則的線、沒畫進來的測試與根目錄檔案數、邊界規則與規則設定檔。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DependencyAnswer {
    pub scope: Option<DependencyUnit>,
    pub units: Vec<LevelUnitAnswer>,
    pub outside_units: Vec<DependencyUnit>,
    pub externals: Vec<ExternalGroup>,
    pub edges: Vec<DependencyEdge>,
    pub cycles: Vec<Vec<String>>,
    pub cycle_breaks: Vec<CycleBreak>,
    pub violations: Vec<DependencyEdge>,
    pub skipped_test_classes: usize,
    pub skipped_root_files: usize,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub boundary_rules: Vec<BoundaryRuleSummary>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub boundary_configs: Vec<BoundaryConfigSummary>,
}
