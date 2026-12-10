use std::collections::BTreeMap;

use serde::Serialize;

use crate::schema::{ExternalCall, SchemaTable, SymbolDoc};
use crate::view::ColumnAccess;
use crate::view::architecture::SystemMap;

/// viewer 補充用的資料：說明、資料表結構、資料庫種類與每張表在哪種資料庫、碰到的欄位、外部呼叫、diff、改動碰到的下游、原始碼連結、系統地圖；
/// 沒有資料的欄位不輸出。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Default)]
pub struct ReportExtensions {
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub docs: BTreeMap<String, SymbolDoc>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub schema: Vec<SchemaTable>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub database_kinds: Vec<String>,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub table_databases: BTreeMap<String, String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub column_access: Vec<ColumnAccess>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub external_calls: Vec<ExternalCall>,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub diffs: BTreeMap<String, String>,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub change_reach: BTreeMap<String, Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub system_map: Option<SystemMap>,
}
