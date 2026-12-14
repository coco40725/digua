use std::collections::{BTreeMap, BTreeSet};

use crate::link::LinkedRequests;
use crate::schema::{EdgeKind, Snapshot};
use crate::view::architecture::SystemGraph;

/// 每個類別畫出（含延遲載入）哪些別的類別，key 和值都是類別的 key；只拿來算測試覆蓋。
#[must_use]
pub fn collect_rendered_classes(snapshot: &Snapshot) -> BTreeMap<String, BTreeSet<String>> {
    let no_requests = LinkedRequests::default();
    let graph = SystemGraph::new(snapshot, &no_requests);
    let mut rendered_by_class: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
    let render_edges = graph
        .edges
        .iter()
        .filter(|edge| edge.kind == EdgeKind::Renders);

    for edge in render_edges {
        let from_class = graph.placements.get(&edge.from);
        let to_class = graph.placements.get(&edge.to);

        if let (Some(from), Some(to)) = (from_class, to_class)
            && from.class_key != to.class_key
        {
            rendered_by_class
                .entry(from.class_key.clone())
                .or_default()
                .insert(to.class_key.clone());
        }
    }

    rendered_by_class
}
