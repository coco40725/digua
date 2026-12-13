use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::view::architecture::{
    CatalogEntry, ClassLineage, DependencyMap, MapProject, SystemMap, TestCoverage,
};
use crate::view::review::ReviewChangeKind;

/// 系統架構畫面的資料：專案與類別（`map`）、類別的繼承關係、入口清單和它們的路線、專案與模組分組、
/// 每張卡這次改到的成員、分層的相依地圖。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ArchitectureView {
    pub map: SystemMap,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub lineage: BTreeMap<String, ClassLineage>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub catalog: Vec<CatalogEntry>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub groups: Vec<MapProject>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub member_changes: BTreeMap<String, BTreeMap<String, ReviewChangeKind>>,
    #[serde(default, skip_serializing_if = "DependencyMap::is_empty")]
    pub dependencies: DependencyMap,
    #[serde(default, skip_serializing_if = "TestCoverage::is_empty")]
    pub test_coverage: TestCoverage,
}
