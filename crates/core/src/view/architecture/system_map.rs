use serde::{Deserialize, Serialize};

use crate::view::architecture::{SystemEntrypoint, SystemProject};

/// 整個系統的地圖：專案、模組、類別，以及所有入口。
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SystemMap {
    pub projects: Vec<SystemProject>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub entrypoints: Vec<SystemEntrypoint>,
}
