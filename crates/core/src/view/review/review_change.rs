use serde::{Deserialize, Serialize};

use crate::schema::SourceLocation;
use crate::trace::{EntrypointPath, TableImpact};
use crate::view::review::ReviewChangeKind;

/// 畫面上的一筆改動：同一個檔案裡同名方法一刪一增時合成一筆簽章改動，`symbol_ids` 列出合進來的 symbol。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReviewChange {
    pub key: String,
    pub symbol_ids: Vec<String>,
    pub name: String,
    pub kind: ReviewChangeKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub location: Option<SourceLocation>,
    pub entrypoints: Vec<EntrypointPath>,
    pub tables: Vec<TableImpact>,
}
