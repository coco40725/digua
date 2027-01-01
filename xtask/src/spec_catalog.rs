use std::collections::BTreeMap;

use serde_json::Value;

/// 四種語言的測試共用的功能清單。
#[derive(Debug, Clone, Default)]
pub struct SpecCatalog {
    folders_by_feature: BTreeMap<String, String>,
}

impl SpecCatalog {
    #[must_use]
    pub fn parse(features_text: &str) -> Option<Self> {
        let features: Value = serde_json::from_str(features_text).ok()?;
        let folders_by_feature = features
            .as_array()?
            .iter()
            .map(parse_feature)
            .collect::<Option<_>>()?;

        Some(Self { folders_by_feature })
    }

    #[must_use]
    pub fn find_folder(&self, feature: &str) -> Option<&str> {
        self.folders_by_feature.get(feature).map(String::as_str)
    }
}

fn parse_feature(feature: &Value) -> Option<(String, String)> {
    let name = feature["name"].as_str()?;
    let folder = feature["folder"].as_str()?;

    Some((name.to_owned(), folder.to_owned()))
}
