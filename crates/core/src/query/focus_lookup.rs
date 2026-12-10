use crate::query::{ResolvedTarget, SymbolMatch};

/// 一個焦點目標字串在 `ViewData` 裡對到的結果：對到的節點、好幾個候選 symbol、或什麼都沒對到。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FocusLookup {
    Found(ResolvedTarget),
    Ambiguous(Vec<SymbolMatch>),
    Missing,
}
