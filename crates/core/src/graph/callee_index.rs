use std::collections::BTreeMap;

use crate::graph::DispatchedCalls;
use crate::schema::{Dispatch, Edge};

/// 每個 symbol 往下一層會走到的 symbol。
pub struct CalleeIndex {
    callees_by_id: BTreeMap<String, Vec<String>>,
}

impl CalleeIndex {
    #[must_use]
    pub fn new(edges: &[Edge], dispatches: &[Dispatch]) -> Self {
        let dispatched_calls = DispatchedCalls::new(dispatches);
        let mut callees_by_id: BTreeMap<String, Vec<String>> = BTreeMap::new();

        for edge in edges
            .iter()
            .filter(|edge| !dispatched_calls.is_replaced(edge))
        {
            callees_by_id
                .entry(edge.from.clone())
                .or_default()
                .push(edge.to.clone());
        }

        for dispatch in dispatches {
            callees_by_id
                .entry(dispatch.from.clone())
                .or_default()
                .push(dispatch.to.clone());
        }

        Self { callees_by_id }
    }

    #[must_use]
    pub fn list_callees(&self, id: &str) -> &[String] {
        self.callees_by_id.get(id).map_or(&[], Vec::as_slice)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::schema::{EdgeKind, EdgeResolution};

    fn create_call(from: &str, to: &str) -> Edge {
        Edge {
            from: from.to_owned(),
            to: to.to_owned(),
            kind: EdgeKind::Calls,
            resolution: EdgeResolution::Exact,
            evidence: None,
        }
    }

    fn create_dispatch(from: &str, via: &str, to: &str) -> Dispatch {
        Dispatch {
            from: from.to_owned(),
            via: via.to_owned(),
            to: to.to_owned(),
            evidence: None,
            registration: None,
        }
    }

    #[test]
    fn dispatched_call_goes_to_the_running_member_instead_of_the_interface() {
        let edges = [
            create_call("SaveMutation", "IHandler.Execute"),
            create_call("CorrectMutation", "IHandler.Execute"),
        ];
        let dispatches = [create_dispatch(
            "SaveMutation",
            "IHandler.Execute",
            "SaveHandler.Execute",
        )];
        let callees = CalleeIndex::new(&edges, &dispatches);

        assert_eq!(
            callees.list_callees("SaveMutation"),
            ["SaveHandler.Execute"]
        );
        assert_eq!(
            callees.list_callees("CorrectMutation"),
            ["IHandler.Execute"]
        );
    }
}
