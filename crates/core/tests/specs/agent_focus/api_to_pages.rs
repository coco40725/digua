//! 功能：agent 聚焦
//! 規則：往上走到 API 之後，只沿著前端的請求找頁面，不再列後端還有誰呼叫它；起點本身就是入口時例外

use crate::fixtures::focus::{
    ADMIN_TOOL, NIGHTLY_JOB, PAGE_ROUTE, REPORT_PAGE, REPORT_QUERY, SCHEDULER, SERVICE,
    build_reporting_snapshot, build_seed_focus, build_source_view, list_members,
};

/// 走到報表 API 後找到 `/reports` 頁面，同樣呼叫它的後台工具不列
#[test]
fn walk_up_reaches_pages_only_through_frontend_requests_past_an_api() {
    let view = build_source_view(&build_reporting_snapshot());
    let focus = build_seed_focus(&view, &[SERVICE]);
    let members = list_members(&focus);

    assert!(members.contains(REPORT_QUERY));
    assert!(members.contains(REPORT_PAGE));
    assert!(members.contains(PAGE_ROUTE));
    assert!(!members.contains(ADMIN_TOOL));
    assert!(!members.contains(SCHEDULER));
}

/// 起點就是夜間排程時，仍會列出註冊它的排程器
#[test]
fn an_entrypoint_seed_is_walked_past_like_trace_walks_its_origin() {
    let view = build_source_view(&build_reporting_snapshot());

    assert!(list_members(&build_seed_focus(&view, &[NIGHTLY_JOB])).contains(SCHEDULER));
}
