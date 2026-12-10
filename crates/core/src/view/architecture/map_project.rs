use serde::{Deserialize, Serialize};

use crate::view::architecture::{MapModule, SystemRegion};

/// 一個專案分組：後端是一個專案，前端依 `src` 底下的前兩段資料夾切成好幾組。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MapProject {
    pub name: String,
    pub path: String,
    pub region: SystemRegion,
    pub modules: Vec<MapModule>,
}
