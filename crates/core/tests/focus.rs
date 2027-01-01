//! 不是規則：結構防線

use std::collections::BTreeSet;

use digua_core::query::Focus;
use digua_core::view::ViewData;

#[test]
fn every_id_the_demo_focus_references_exists_in_the_demo_view_data() {
    let view: ViewData =
        serde_json::from_str(include_str!("../../../viewer/demo/report.json")).unwrap();
    let focus: Focus =
        serde_json::from_str(include_str!("../../../viewer/demo/focus.json")).unwrap();
    let card_keys: BTreeSet<&str> = view.cards.iter().map(|card| card.key.as_str()).collect();
    let node_ids: BTreeSet<&str> = view.nodes.iter().map(|node| node.id.as_str()).collect();
    let picked_members = focus
        .selected
        .iter()
        .filter_map(|pick| pick.member.as_ref());
    let picked_cards = focus.selected.iter().map(|pick| &pick.card);

    assert!(
        focus
            .cards
            .iter()
            .chain(picked_cards)
            .all(|card| card_keys.contains(card.as_str()))
    );
    assert!(
        focus
            .members
            .iter()
            .chain(picked_members)
            .all(|id| node_ids.contains(id.as_str()))
    );
}
