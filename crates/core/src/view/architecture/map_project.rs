use serde::{Deserialize, Serialize};

use crate::view::architecture::{FolderNode, MapModule, SystemRegion};

/// 地圖上的一個專案框：後端是一個專案，前端依 `src` 底下的前兩段資料夾切成好幾框；`root` 是它的資料夾樹。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MapProject {
    pub name: String,
    pub path: String,
    pub region: SystemRegion,
    pub modules: Vec<MapModule>,
    pub root: FolderNode,
}
