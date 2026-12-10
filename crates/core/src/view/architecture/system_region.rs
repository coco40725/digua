use serde::Serialize;

/// 專案畫在前端區還是後端區。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum SystemRegion {
    Frontend,
    Backend,
}
