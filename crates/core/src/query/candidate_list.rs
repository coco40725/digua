use serde::Serialize;

use crate::query::SeedCandidate;

/// 一類候選：總共對到幾個，和照名稱排序後的前幾個。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Default)]
pub struct CandidateList {
    pub total: usize,
    pub candidates: Vec<SeedCandidate>,
}
