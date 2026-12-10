use serde::{Deserialize, Serialize};

/// 審查單元是頁面還是 API。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ReviewUnitKind {
    Page,
    Api,
}
