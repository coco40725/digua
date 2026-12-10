use serde::{Deserialize, Serialize};

use crate::schema::TypeDeclarationKind;

/// 一張類別卡裝的是什麼：C# 照型別宣告；前端檔案有元件算 `Component`，否則有 `use` 開頭的函式算 `Hook`。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ClassKind {
    Class,
    Record,
    Struct,
    Interface,
    Enum,
    Delegate,
    Component,
    Hook,
    Function,
    Operation,
}

impl From<TypeDeclarationKind> for ClassKind {
    fn from(kind: TypeDeclarationKind) -> Self {
        match kind {
            TypeDeclarationKind::Class => Self::Class,
            TypeDeclarationKind::Record => Self::Record,
            TypeDeclarationKind::Struct => Self::Struct,
            TypeDeclarationKind::Interface => Self::Interface,
            TypeDeclarationKind::Enum => Self::Enum,
            TypeDeclarationKind::Delegate => Self::Delegate,
        }
    }
}
