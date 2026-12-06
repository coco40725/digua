use std::collections::BTreeMap;

use crate::schema::Snapshot;

/// 每個 symbol 往下一層會走到的 symbol。
pub struct CalleeIndex {
    callees_by_id: BTreeMap<String, Vec<String>>,
}

impl CalleeIndex {
    #[must_use]
    pub fn new(snapshot: &Snapshot) -> Self {
        let mut callees_by_id: BTreeMap<String, Vec<String>> = BTreeMap::new();

        for edge in &snapshot.edges {
            callees_by_id
                .entry(edge.from.clone())
                .or_default()
                .push(edge.to.clone());
        }

        Self { callees_by_id }
    }

    #[must_use]
    pub fn list_callees(&self, id: &str) -> &[String] {
        self.callees_by_id.get(id).map_or(&[], Vec::as_slice)
    }
}
