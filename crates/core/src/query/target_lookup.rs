use crate::query::{NoteTarget, SymbolMatch};

/// 一個目標字串對到的結果：唯一的目標、好幾個候選 symbol、或什麼都沒對到。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TargetLookup {
    Found(NoteTarget),
    Ambiguous(Vec<SymbolMatch>),
    Missing,
}
