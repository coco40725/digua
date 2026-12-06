use serde::{Deserialize, Serialize};

/// symbol 的種類。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SymbolKind {
    Method,
    Constructor,
    Accessor,
    Resolver,
}
