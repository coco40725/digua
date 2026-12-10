use serde::{Deserialize, Serialize};

use crate::view::architecture::{SystemModule, SystemRegion};

/// 系統地圖上的一個專案：C# 的 csproj 或前端的 tsconfig。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SystemProject {
    pub name: String,
    pub path: String,
    pub region: SystemRegion,
    pub modules: Vec<SystemModule>,
}
