use serde::{Deserialize, Serialize};

/// namespace 相依規則的種類：`Forbid` 是 from 不能用 to，`Only` 是 from 只能用 to。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NamespaceRuleMode {
    Forbid,
    Only,
}
