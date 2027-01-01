//! 功能：agent 聚焦
//! 規則：可以只放一張卡片，也可以指定展開哪個成員，不必往上往下找

use digua_core::query::{FocusPick, FocusRequest, build_focus};

use crate::fixtures::focus::{
    ORDER_CARD, ORDER_REPOSITORY, build_reporting_snapshot, build_source_view, to_targets,
};

/// 只要求顯示 `OrderController`，畫面就只放這張卡，成員不展開，也不選取
#[test]
fn shown_card_is_listed_without_expanding_its_members() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        show: to_targets(&["card:cs:Shop.OrderController"]),
        ..FocusRequest::default()
    };
    let focus = build_focus(&view, "orders", request, "2026-12-10T10:00:00Z");

    assert_eq!(focus.cards, [ORDER_CARD]);
    assert_eq!(focus.members, Vec::<String>::new());
    assert_eq!(focus.selected, Vec::<FocusPick>::new());
}

/// 要求展開某個方法，那個方法所在的卡片也會一起放上來
#[test]
fn expanded_member_is_listed_with_its_card() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        expand: to_targets(&[ORDER_REPOSITORY]),
        ..FocusRequest::default()
    };
    let focus = build_focus(&view, "orders", request, "2026-12-10T10:00:00Z");

    assert_eq!(focus.members, [ORDER_REPOSITORY]);
    assert_eq!(focus.cards, ["cs:Shop.OrderRepository"]);
}
