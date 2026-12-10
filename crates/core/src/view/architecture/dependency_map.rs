use serde::{Deserialize, Serialize};

use crate::view::architecture::{DependencyLevel, DependencyUnit, ExternalGroup};

/// 分層的相依地圖：所有單元、底部的外部群組、最上層和每個可以展開的單元各一層，
/// 以及沒畫進來的測試類別數和前端根目錄檔案數。
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct DependencyMap {
    pub units: Vec<DependencyUnit>,
    pub externals: Vec<ExternalGroup>,
    pub levels: Vec<DependencyLevel>,
    #[serde(default)]
    pub skipped_test_classes: usize,
    #[serde(default)]
    pub skipped_root_files: usize,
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
