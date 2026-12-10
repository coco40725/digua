use serde::{Deserialize, Serialize};

/// C# 型別宣告的種類；record struct 也算 `Record`。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TypeDeclarationKind {
    Class,
    Record,
    Struct,
    Interface,
    Enum,
    Delegate,
}
