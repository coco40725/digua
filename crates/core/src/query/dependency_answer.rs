use serde::Serialize;

use crate::query::LevelUnitAnswer;
use crate::view::architecture::{
    ArchitectureConfigCoverage, DependencyEdge, DependencyUnit, ExternalGroup,
};

/// 相依地圖一層的回答：展開的單元、這層的單元與排法、線另一端的單元與外部群組、線、循環，
/// 違反宣告分層的線另外列一次，加上架構設定檔讀得怎樣。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DependencyAnswer {
    pub scope: Option<DependencyUnit>,
    pub units: Vec<LevelUnitAnswer>,
    pub outside_units: Vec<DependencyUnit>,
    pub externals: Vec<ExternalGroup>,
    pub edges: Vec<DependencyEdge>,
    pub cycles: Vec<Vec<String>>,
    pub violations: Vec<DependencyEdge>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub config: Option<ArchitectureConfigCoverage>,
}
