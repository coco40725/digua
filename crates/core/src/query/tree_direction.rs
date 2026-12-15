/// 機制樹往哪個方向長：往下找被呼叫的，或往上找呼叫者。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TreeDirection {
    Callees,
    Callers,
}

const CALLEE_DEPTH: usize = 12;
const CALLER_DEPTH: usize = 4;
const CALLEE_HITS: usize = 40;
const CALLER_HITS: usize = 8;

impl TreeDirection {
    #[must_use]
    pub fn max_depth(self) -> usize {
        match self {
            Self::Callees => CALLEE_DEPTH,
            Self::Callers => CALLER_DEPTH,
        }
    }

    #[must_use]
    pub fn max_hits(self) -> usize {
        match self {
            Self::Callees => CALLEE_HITS,
            Self::Callers => CALLER_HITS,
        }
    }
}
