//! 不是規則：結構防線

#[allow(dead_code, reason = "這個檔只用到其中幾個 helper")]
#[path = "specs/fixtures/architecture_projection.rs"]
mod fixtures;
mod support;

use std::collections::BTreeSet;

use digua_core::view::ViewEdgeKind;
use fixtures::build_shop_view;

#[test]
fn shop_fixture_covers_every_edge_kind_the_map_projects() {
    let view = build_shop_view();
    let head_edge_kinds: BTreeSet<ViewEdgeKind> = view
        .edges
        .iter()
        .filter(|edge| !edge.from_base)
        .map(|edge| edge.kind)
        .collect();

    assert_eq!(
        head_edge_kinds,
        BTreeSet::from([
            ViewEdgeKind::Calls,
            ViewEdgeKind::References,
            ViewEdgeKind::Implements,
            ViewEdgeKind::Overrides,
            ViewEdgeKind::Renders,
            ViewEdgeKind::Requests,
            ViewEdgeKind::Reads,
            ViewEdgeKind::Writes,
            ViewEdgeKind::Maps,
            ViewEdgeKind::External,
        ])
    );
}
