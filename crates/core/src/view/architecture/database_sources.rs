use std::collections::BTreeMap;

use crate::trace::TableImpact;
use crate::view::ColumnAccess;

/// 系統架構的資料庫區要用的資料：schema 的表名（照 schema 順序）、這次 MR 碰到的表、
/// 整個程式碼的欄位存取、每張表在哪種資料庫、專案用到的資料庫種類。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct DatabaseSources {
    pub schema_tables: Vec<String>,
    pub impact_tables: Vec<TableImpact>,
    pub column_access: Vec<ColumnAccess>,
    pub table_databases: BTreeMap<String, String>,
    pub database_kinds: Vec<String>,
}
