use std::collections::BTreeSet;

use crate::schema::{Dispatch, Edge, EdgeKind};

/// extractor 已經知道實際跑到哪個成員的呼叫；這些呼叫往下、往上都改走 `Dispatch` 的 `to`。
pub struct DispatchedCalls {
    replaced_calls: BTreeSet<(String, String)>,
}

impl DispatchedCalls {
    #[must_use]
    pub fn new(dispatches: &[Dispatch]) -> Self {
        let replaced_calls = dispatches
            .iter()
            .map(|dispatch| (dispatch.from.clone(), dispatch.via.clone()))
            .collect();

        Self { replaced_calls }
    }

    #[must_use]
    pub fn is_replaced(&self, edge: &Edge) -> bool {
        edge.kind == EdgeKind::Calls
            && self
                .replaced_calls
                .contains(&(edge.from.clone(), edge.to.clone()))
    }
}
