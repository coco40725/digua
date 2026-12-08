use serde::Serialize;

use crate::impact::{EntrypointPath, TableImpact};

/// 一個 symbol 往上走得到的入口（含路徑），往下碰得到的資料表。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SymbolReach {
    pub entrypoints: Vec<EntrypointPath>,
    pub tables: Vec<TableImpact>,
}
