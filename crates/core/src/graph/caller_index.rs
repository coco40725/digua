use std::collections::BTreeMap;

use crate::schema::{Edge, EdgeKind};

/// 每個 symbol 改了之後，往上一層會受影響的 symbol；`requests` 邊另外分開記。
pub struct CallerIndex {
    callers_by_id: BTreeMap<String, Vec<String>>,
    requesters_by_id: BTreeMap<String, Vec<String>>,
}

impl CallerIndex {
    #[must_use]
    pub fn new(edges: &[Edge]) -> Self {
        let mut callers_by_id: BTreeMap<String, Vec<String>> = BTreeMap::new();
        let mut requesters_by_id: BTreeMap<String, Vec<String>> = BTreeMap::new();

        for edge in edges {
            push_caller(&mut callers_by_id, edge);
        }

        for edge in edges.iter().filter(|edge| edge.kind == EdgeKind::Requests) {
            push_caller(&mut requesters_by_id, edge);
        }

        for callers in callers_by_id
            .values_mut()
            .chain(requesters_by_id.values_mut())
        {
            callers.sort();
            callers.dedup();
        }

        Self {
            callers_by_id,
            requesters_by_id,
        }
    }

    #[must_use]
    pub fn list_callers(&self, id: &str) -> &[String] {
        self.callers_by_id.get(id).map_or(&[], Vec::as_slice)
    }

    #[must_use]
    pub fn list_requesters(&self, id: &str) -> &[String] {
        self.requesters_by_id.get(id).map_or(&[], Vec::as_slice)
    }
}

fn push_caller(callers_by_id: &mut BTreeMap<String, Vec<String>>, edge: &Edge) {
    callers_by_id
        .entry(edge.to.clone())
        .or_default()
        .push(edge.from.clone());
}
