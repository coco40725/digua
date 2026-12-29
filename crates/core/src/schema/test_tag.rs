use serde::{Deserialize, Serialize};

/// 測試自己標的一個分類，例如 xUnit 的 `[Trait("Feature", "結帳")]`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TestTag {
    pub name: String,
    pub value: String,
}
