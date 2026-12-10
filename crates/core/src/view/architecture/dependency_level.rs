use serde::{Deserialize, Serialize};

use crate::view::architecture::{DependencyEdge, RankedUnit};

/// 相依地圖的一層：`scope` 是展開的單元（最上層沒有），`units` 是它底下的單元；
/// `edges` 是至少一端在裡面的線，外面那端換成它的祖先或外部群組；`cycles` 列出互相依賴的單元。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DependencyLevel {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scope: Option<String>,
    pub units: Vec<RankedUnit>,
    pub edges: Vec<DependencyEdge>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub cycles: Vec<Vec<String>>,
}
