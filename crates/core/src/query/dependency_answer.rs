use serde::Serialize;

use crate::query::LevelUnitAnswer;
use crate::view::architecture::{
    ArchitectureConfigCoverage, DependencyEdge, DependencyUnit, ExternalGroup,
};

/// 相依地圖一層的回答：展開的單元、這層的單元與排法、線另一端的單元與外部群組、畫出來的線、
/// 被更長的路徑蓋過的線、循環、違反分層的線、沒畫進來的測試與根目錄檔案數，加上設定檔讀得怎樣。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DependencyAnswer {
    pub scope: Option<DependencyUnit>,
    pub units: Vec<LevelUnitAnswer>,
    pub outside_units: Vec<DependencyUnit>,
    pub externals: Vec<ExternalGroup>,
    pub edges: Vec<DependencyEdge>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub implied_edges: Vec<DependencyEdge>,
    pub cycles: Vec<Vec<String>>,
    pub violations: Vec<DependencyEdge>,
    pub skipped_test_classes: usize,
    pub skipped_root_files: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub config: Option<ArchitectureConfigCoverage>,
}
