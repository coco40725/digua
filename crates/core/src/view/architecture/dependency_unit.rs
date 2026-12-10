use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::view::architecture::{ClassKind, DependencyUnitKind, SystemRegion};

/// 相依地圖上的一個單元；`parent` 是包住它的單元，`layer` 是它落在宣告的第幾層（從 0 算，上層在前）。
/// 非類別的單元另有底下各種類別卡的張數（`kinds`），和它自己與底下每一層合計有幾個循環（`nested_cycles`）。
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
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub kinds: BTreeMap<ClassKind, usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub nested_cycles: Option<usize>,
}
