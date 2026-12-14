use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::view::architecture::{
    BoundaryConfigSummary, BoundaryRuleSummary, DependencyLevel, DependencyUnit, ExternalGroup,
};

/// 分層的相依地圖：所有單元、外部群組、每一層、外部服務落在哪個群組、沒畫進來的測試與根目錄檔案數，
/// 以及讀到的邊界規則設定檔與規則（線上的 `rules` 指向 `boundary_rules`）。
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct DependencyMap {
    pub units: Vec<DependencyUnit>,
    pub externals: Vec<ExternalGroup>,
    pub levels: Vec<DependencyLevel>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub service_groups: BTreeMap<String, String>,
    #[serde(default)]
    pub skipped_test_classes: usize,
    #[serde(default)]
    pub skipped_root_files: usize,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub boundary_rules: Vec<BoundaryRuleSummary>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub boundary_configs: Vec<BoundaryConfigSummary>,
}

impl DependencyMap {
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.units.is_empty()
    }

    #[must_use]
    pub fn find_level(&self, scope: Option<&str>) -> Option<&DependencyLevel> {
        self.levels
            .iter()
            .find(|level| level.scope.as_deref() == scope)
    }
}
