use serde::{Deserialize, Serialize};

use crate::view::architecture::{DependencyUnitKind, SystemRegion};

/// 相依地圖上的一個單元；`parent` 是包住它的單元，`layer` 是它落在宣告的第幾層（從 0 算，上層在前）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DependencyUnit {
    pub id: String,
    pub name: String,
    pub kind: DependencyUnitKind,
    pub region: SystemRegion,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parent: Option<String>,
    pub class_count: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub layer: Option<usize>,
}
