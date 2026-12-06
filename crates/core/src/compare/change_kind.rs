use serde::Serialize;

/// 一個 symbol 在兩個版本之間怎麼變。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum ChangeKind {
    Added,
    Removed,
    Body,
}
