use serde::{Deserialize, Serialize};

use crate::view::architecture::SystemRegion;

/// 被分析的 repo 宣告的分層：前後端各一串由上到下的單元名稱，沒列到的單元不受限制。
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DeclaredLayers {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub backend: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub frontend: Vec<String>,
}

impl DeclaredLayers {
    #[must_use]
    pub fn list(&self, region: SystemRegion) -> &[String] {
        match region {
            SystemRegion::Backend => &self.backend,
            SystemRegion::Frontend => &self.frontend,
        }
    }

    #[must_use]
    pub fn find_layer(&self, region: SystemRegion, unit_name: &str) -> Option<usize> {
        self.list(region)
            .iter()
            .position(|layer_name| layer_name == unit_name)
    }
}
