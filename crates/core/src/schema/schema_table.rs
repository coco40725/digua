use serde::{Deserialize, Serialize};

use crate::schema::{SchemaColumn, SchemaForeignKey, SchemaIndex, SchemaTableSource};

/// 一張資料表的結構，以及它取自哪一種來源、哪個檔案。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SchemaTable {
    pub name: String,
    pub source: SchemaTableSource,
    pub source_path: String,
    pub columns: Vec<SchemaColumn>,
    pub indexes: Vec<SchemaIndex>,
    pub foreign_keys: Vec<SchemaForeignKey>,
}
