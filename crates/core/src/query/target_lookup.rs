use crate::query::{NoteTarget, SymbolMatch};

/// 一個筆記目標字串對到的結果：唯一的掛點、好幾個候選 symbol、或什麼都沒對到。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TargetLookup {
    Found(NoteTarget),
    Ambiguous(Vec<SymbolMatch>),
    Missing,
}
