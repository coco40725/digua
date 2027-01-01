//! 功能：agent 聚焦
//! 規則：重新分析之後，原本的聚焦照新的程式重算，對不到的目標列出來，其他的照常顯示

use digua_core::query::{FocusRequest, FocusRole, UnresolvedReason, UnresolvedTarget, build_focus};

use crate::fixtures::focus::{
    FORMATTER, ORDER_API, REPORT_TABLE, SERVICE, build_reporting_snapshot, build_source_view,
    list_members, to_targets,
};

/// 新版刪掉一個起點和一張卡，兩個都列為對不到，另一個起點仍然帶出 reports
#[test]
fn recomputing_a_saved_focus_on_a_new_head_reports_what_no_longer_resolves() {
    let first = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        seeds: to_targets(&[FORMATTER, SERVICE]),
        show: to_targets(&["card:cs:Shop.OrderController"]),
        ..FocusRequest::default()
    };
    let saved = build_focus(&first, "reporting", request, "2026-12-10T10:00:00Z");
    let mut next = build_reporting_snapshot();

    let is_kept = |id: &str| id != FORMATTER && id != ORDER_API;

    next.symbols.retain(|symbol| is_kept(&symbol.id));
    next.edges
        .retain(|edge| is_kept(&edge.from) && is_kept(&edge.to));

    let recomputed = build_focus(
        &build_source_view(&next),
        &saved.name,
        saved.request.clone(),
        "2026-12-11T10:00:00Z",
    );
    let unresolved_targets: Vec<&str> = recomputed
        .unresolved
        .iter()
        .map(|unresolved| unresolved.target.as_str())
        .collect();

    assert_eq!(
        unresolved_targets,
        [FORMATTER, "card:cs:Shop.OrderController"]
    );
    assert!(list_members(&recomputed).contains(REPORT_TABLE));
    assert!(!list_members(&recomputed).contains(FORMATTER));
    assert_eq!(recomputed.request, saved.request);
}

/// 找不到的和對到好幾個的分開註明，也寫出是起點、要顯示的還是要展開的
#[test]
fn targets_that_resolve_to_nothing_or_to_several_symbols_are_reported_by_role() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        seeds: to_targets(&["Gone.Method", SERVICE]),
        show: to_targets(&["card:cs:Shop.Gone"]),
        expand: to_targets(&["Load"]),
        select: Vec::new(),
        depth: None,
    };
    let focus = build_focus(&view, "reporting", request, "2026-12-10T10:00:00Z");
    let unresolved_target = |target: &str, role, reason| UnresolvedTarget {
        target: target.to_owned(),
        role,
        reason,
    };

    assert_eq!(
        focus.unresolved,
        [
            unresolved_target("Gone.Method", FocusRole::Seed, UnresolvedReason::Missing),
            unresolved_target(
                "card:cs:Shop.Gone",
                FocusRole::Show,
                UnresolvedReason::Missing
            ),
            unresolved_target("Load", FocusRole::Expand, UnresolvedReason::Ambiguous),
        ]
    );
    assert!(list_members(&focus).contains(REPORT_TABLE));
}
