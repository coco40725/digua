use serde::{Deserialize, Serialize};

use crate::schema::EntrypointKind;
use crate::view::architecture::{CatalogRoute, CatalogSection};

/// 入口清單的一列：一個頁面、API 或排程，以及它的路線；不列在清單上的入口（GraphQL 型別底下的欄位）沒有 `section`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CatalogEntry {
    pub key: String,
    pub kind: EntrypointKind,
    pub label: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub section: Option<CatalogSection>,
    pub is_test: bool,
    pub routes: Vec<CatalogRoute>,
}
