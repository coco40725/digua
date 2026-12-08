use serde::Serialize;

use crate::impact::TableImpact;
use crate::query::SymbolMatch;
use crate::schema::SymbolDoc;

/// 一個 symbol 的位置、說明、直接呼叫它的、它直接呼叫的、它送的 SQL 碰到的表。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SymbolDescription {
    pub symbol: SymbolMatch,
    pub doc: Option<SymbolDoc>,
    pub callers: Vec<SymbolMatch>,
    pub callees: Vec<SymbolMatch>,
    pub tables: Vec<TableImpact>,
}
