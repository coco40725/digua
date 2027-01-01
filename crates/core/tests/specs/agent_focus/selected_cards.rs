//! 功能：agent 聚焦
//! 規則：沒指定選取時，選起點；有指定就照指定的選，那張卡也會放上來

use digua_core::query::{FocusPick, FocusRequest, build_focus};

use crate::fixtures::focus::{
    ORDER_API, ORDER_CARD, REPORT_TABLE, build_reporting_snapshot, build_seed_focus,
    build_source_view, to_targets,
};

const SERVICE_CARD: &str = "cs:Shop.ReportService";

/// 起點是一張卡和一張資料表，兩個都被選取
#[test]
fn seeds_are_selected_when_nothing_else_is() {
    let view = build_source_view(&build_reporting_snapshot());
    let focus = build_seed_focus(&view, &["card:cs:Shop.ReportService", REPORT_TABLE]);

    assert_eq!(
        focus.selected,
        [
            FocusPick {
                card: SERVICE_CARD.to_owned(),
                member: None,
            },
            FocusPick {
                card: REPORT_TABLE.to_owned(),
                member: Some(REPORT_TABLE.to_owned()),
            },
        ]
    );
}

/// 起點是 reports，指定選取訂單 API，結果只選取訂單 API，`OrderController` 也放上來
#[test]
fn explicit_selection_replaces_the_seeds_and_brings_its_card() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        seeds: to_targets(&[REPORT_TABLE]),
        select: to_targets(&[ORDER_API]),
        ..FocusRequest::default()
    };
    let focus = build_focus(&view, "reporting", request, "2026-12-10T10:00:00Z");

    assert_eq!(
        focus.selected,
        [FocusPick {
            card: ORDER_CARD.to_owned(),
            member: Some(ORDER_API.to_owned()),
        }]
    );
    assert!(focus.cards.contains(&ORDER_CARD.to_owned()));
}
