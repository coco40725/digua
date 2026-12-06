use serde::{Deserialize, Serialize};

/// 追不下去的原因。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum UnresolvedReason {
    UnresolvedSymbol,
    Dynamic,
    DynamicSql,
}
