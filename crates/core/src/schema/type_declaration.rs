use serde::{Deserialize, Serialize};

use crate::schema::{SourceLocation, TypeDeclarationKind};

/// C# 一個型別宣告在哪個檔案、第幾行；`id` 是 `cs:組件名:T:型別`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TypeDeclaration {
    pub id: String,
    pub kind: TypeDeclarationKind,
    pub name: String,
    pub location: SourceLocation,
}
