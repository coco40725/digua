use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;

/// 共用的功能清單，加上還沒改寫的測試檔名單。
#[derive(Debug, Clone, Default)]
pub struct SpecCatalog {
    folders_by_feature: BTreeMap<String, String>,
    pending_paths: BTreeSet<String>,
}

impl SpecCatalog {
    #[must_use]
    pub fn parse(features_text: &str, pending_text: &str) -> Option<Self> {
        let features: Value = serde_json::from_str(features_text).ok()?;
        let folders_by_feature = features
            .as_array()?
            .iter()
            .map(parse_feature)
            .collect::<Option<_>>()?;
        let pending_paths = pending_text
            .lines()
            .map(str::trim)
            .filter(|line| !line.is_empty())
            .map(str::to_owned)
            .collect();

        Some(Self {
            folders_by_feature,
            pending_paths,
        })
    }

    #[must_use]
    pub fn find_folder(&self, feature: &str) -> Option<&str> {
        self.folders_by_feature.get(feature).map(String::as_str)
    }

    #[must_use]
    pub fn is_pending(&self, relative_path: &str) -> bool {
        self.pending_paths.contains(relative_path)
    }

    pub fn list_pending(&self) -> impl Iterator<Item = &str> {
        self.pending_paths.iter().map(String::as_str)
    }
}

fn parse_feature(feature: &Value) -> Option<(String, String)> {
    let name = feature["name"].as_str()?;
    let folder = feature["folder"].as_str()?;

    Some((name.to_owned(), folder.to_owned()))
}
