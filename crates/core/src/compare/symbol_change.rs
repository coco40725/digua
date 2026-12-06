use serde::Serialize;

use crate::compare::ChangeKind;

/// 改動過的一個 symbol。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SymbolChange {
    pub id: String,
    pub change: ChangeKind,
}

impl SymbolChange {
    #[must_use]
    pub fn new(id: &str, change: ChangeKind) -> Self {
        Self {
            id: id.to_owned(),
            change,
        }
    }
}
