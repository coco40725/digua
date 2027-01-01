//! 功能：agent 聚焦
//! 規則：聚焦裡的卡片和成員，報告裡都找得到

use std::collections::BTreeSet;

use digua_core::query::{FocusRequest, UnresolvedTarget, build_focus};

use crate::fixtures::focus::{
    ORDER_REPOSITORY, REPORT_TABLE, SERVICE, build_reporting_snapshot, build_source_view,
    to_targets,
};

/// 起點、顯示、展開、選取都用上，結果裡的每張卡、每個成員都在報告裡，成員和選取的卡片也都在聚焦的卡片清單裡
#[test]
fn every_id_a_focus_references_exists_in_the_view_data() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        seeds: to_targets(&[SERVICE, "card:cs:Shop.ReportResolver"]),
        show: to_targets(&["card:cs:Shop.OrderController", "/reports"]),
        expand: to_targets(&[ORDER_REPOSITORY]),
        select: to_targets(&[REPORT_TABLE, "card:cs:Shop.AdminTool"]),
        depth: None,
    };
    let focus = build_focus(&view, "reporting", request, "2026-12-10T10:00:00Z");
    let card_keys: BTreeSet<&str> = view.cards.iter().map(|card| card.key.as_str()).collect();
    let cards_by_node: std::collections::BTreeMap<&str, &str> = view
        .nodes
        .iter()
        .map(|node| (node.id.as_str(), node.card.as_str()))
        .collect();
    let focus_cards: BTreeSet<&str> = focus.cards.iter().map(String::as_str).collect();
    let node_ids = focus
        .members
        .iter()
        .chain(
            focus
                .selected
                .iter()
                .filter_map(|pick| pick.member.as_ref()),
        )
        .chain(&focus.unreached)
        .chain(&focus.cut_at);

    assert_eq!(focus.unresolved, Vec::<UnresolvedTarget>::new());
    assert!(
        focus
            .cards
            .iter()
            .all(|card| card_keys.contains(card.as_str()))
    );
    assert!(
        node_ids
            .into_iter()
            .all(|id| cards_by_node.contains_key(id.as_str()))
    );
    assert!(
        focus
            .members
            .iter()
            .all(|member| focus_cards.contains(cards_by_node[member.as_str()]))
    );
    assert!(
        focus
            .selected
            .iter()
            .all(|pick| focus_cards.contains(pick.card.as_str()))
    );
}
