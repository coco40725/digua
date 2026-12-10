use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::view::architecture::{
    CatalogEntry, ClassLineage, DatabaseGroup, DependencyMap, MapProject, SystemMap,
};
use crate::view::review::ReviewChangeKind;

/// 系統架構畫面的資料：系統地圖、類別的繼承關係、入口清單和它們的路線、地圖上的專案與資料夾分組、
/// 只被前端呼叫的外部服務、依資料庫種類分組的資料表、每張卡這次改到的成員、分層的相依地圖。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ArchitectureView {
    pub map: SystemMap,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub lineage: BTreeMap<String, ClassLineage>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub catalog: Vec<CatalogEntry>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub groups: Vec<MapProject>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub frontend_services: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub databases: Vec<DatabaseGroup>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub member_changes: BTreeMap<String, BTreeMap<String, ReviewChangeKind>>,
    #[serde(default, skip_serializing_if = "DependencyMap::is_empty")]
    pub dependencies: DependencyMap,
}
