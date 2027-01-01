use std::collections::BTreeMap;

use crate::graph::DispatchedCalls;
use crate::schema::{Dispatch, Edge, EdgeKind};

/// 每個 symbol 改了之後，往上一層會受影響的 symbol；`requests` 邊另外分開記。
pub struct CallerIndex {
    callers_by_id: BTreeMap<String, Vec<String>>,
    requesters_by_id: BTreeMap<String, Vec<String>>,
}

impl CallerIndex {
    #[must_use]
    pub fn new(edges: &[Edge], dispatches: &[Dispatch]) -> Self {
        let dispatched_calls = DispatchedCalls::new(dispatches);
        let mut callers_by_id: BTreeMap<String, Vec<String>> = BTreeMap::new();
        let mut requesters_by_id: BTreeMap<String, Vec<String>> = BTreeMap::new();

        for edge in edges
            .iter()
            .filter(|edge| !dispatched_calls.is_replaced(edge))
        {
            push_caller(&mut callers_by_id, edge);
        }

        for dispatch in dispatches {
            callers_by_id
                .entry(dispatch.to.clone())
                .or_default()
                .push(dispatch.from.clone());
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

/// 功能：追出改動影響到哪裡
/// 規則：同一個介面有好幾個實作，而且知道實際跑哪一個時，只追真的會跑的那個
#[cfg(test)]
mod registered_dispatch_tests {
    use super::*;
    use crate::schema::EdgeResolution;

    /// 從存檔的處理器往上，只找到存檔的操作；介面往上只剩另一個操作
    #[test]
    fn dispatched_caller_reaches_only_the_member_it_runs() {
        let edges = [
            create_edge("SaveMutation", "IHandler.Execute", EdgeKind::Calls),
            create_edge("CorrectMutation", "IHandler.Execute", EdgeKind::Calls),
            create_edge(
                "IHandler.Execute",
                "CorrectHandler.Execute",
                EdgeKind::Implements,
            ),
        ];
        let dispatches = [Dispatch {
            from: "SaveMutation".to_owned(),
            via: "IHandler.Execute".to_owned(),
            to: "SaveHandler.Execute".to_owned(),
            evidence: None,
            registration: None,
        }];
        let callers = CallerIndex::new(&edges, &dispatches);

        assert_eq!(
            callers.list_callers("IHandler.Execute"),
            ["CorrectMutation"]
        );
        assert_eq!(
            callers.list_callers("SaveHandler.Execute"),
            ["SaveMutation"]
        );
    }

    fn create_edge(from: &str, to: &str, kind: EdgeKind) -> Edge {
        Edge {
            from: from.to_owned(),
            to: to.to_owned(),
            kind,
            resolution: EdgeResolution::Exact,
            evidence: None,
        }
    }
}
