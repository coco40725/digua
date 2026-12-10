use crate::query::SymbolMatch;
use crate::view::feature::FeatureSeed;

/// 一個起點字串在 `ViewData` 裡對到的結果：對到的節點、好幾個候選 symbol、或什麼都沒對到。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SeedLookup {
    Found(FeatureSeed),
    Ambiguous(Vec<SymbolMatch>),
    Missing,
}
