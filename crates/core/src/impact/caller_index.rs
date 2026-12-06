use std::collections::BTreeMap;

use crate::schema::Snapshot;

/// 每個 symbol 改了之後，往上一層會受影響的 symbol。
pub struct CallerIndex {
    callers_by_id: BTreeMap<String, Vec<String>>,
}

impl CallerIndex {
    #[must_use]
    pub fn new(snapshot: &Snapshot) -> Self {
        let mut callers_by_id: BTreeMap<String, Vec<String>> = BTreeMap::new();

        for edge in &snapshot.edges {
            callers_by_id
                .entry(edge.to.clone())
                .or_default()
                .push(edge.from.clone());
        }

        for callers in callers_by_id.values_mut() {
            callers.sort();
            callers.dedup();
        }

        Self { callers_by_id }
    }

    #[must_use]
    pub fn list_callers(&self, id: &str) -> &[String] {
        self.callers_by_id.get(id).map_or(&[], Vec::as_slice)
    }
}
