use serde::Serialize;

use crate::schema::{SourceLocation, Symbol, SymbolKind};

/// 一個查詢字串對到的 symbol：完整 id、名字、種類、位置。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SymbolMatch {
    pub id: String,
    pub name: String,
    pub kind: SymbolKind,
    pub location: SourceLocation,
}

impl From<&Symbol> for SymbolMatch {
    fn from(symbol: &Symbol) -> Self {
        Self {
            id: symbol.id.clone(),
            name: symbol.name.clone(),
            kind: symbol.kind,
            location: symbol.location.clone(),
        }
    }
}
