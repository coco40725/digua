use serde::{Deserialize, Serialize};

use crate::view::architecture::DeclaredLayers;

/// 被分析的 repo 根目錄 `.digua/architecture.yml` 的內容；目前只有 `layers`。
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ArchitectureConfig {
    #[serde(default)]
    pub layers: DeclaredLayers,
}
