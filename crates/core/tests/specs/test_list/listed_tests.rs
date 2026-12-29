//! 功能：測試清單
//! 規則：C# 和前端的測試都會列出來

use digua_core::merge::merge_snapshots;
use digua_core::schema::{Snapshot, SourceLocation, TestCase, TestLevel};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::strip_tests;
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};

use crate::support::build_snapshot;

/// 一個 C# 測試、一個前端測試：拿掉測試的程式之後，清單裡兩個都還在
#[test]
fn test_cases_of_every_extractor_reach_the_view_after_test_code_is_stripped() {
    let snapshots = vec![build_tested_snapshot("cs:a"), build_tested_snapshot("ts:b")];
    let merged = merge_snapshots("head", snapshots);
    let view = build_view(&strip_tests(&merged));
    let ids: Vec<&str> = view
        .test_cases
        .iter()
        .map(|case| case.id.as_str())
        .collect();

    assert_eq!(ids, ["cs:a", "ts:b"]);
}

fn build_tested_snapshot(id: &str) -> Snapshot {
    let mut snapshot = build_snapshot(Vec::new(), Vec::new());

    snapshot.test_cases = vec![TestCase {
        id: id.to_owned(),
        groups: vec!["結帳".to_owned()],
        name: "滿千折百".to_owned(),
        tags: Vec::new(),
        level: TestLevel::Unit,
        proof: None,
        skipped: None,
        location: SourceLocation {
            path: "tests/cart.test.ts".to_owned(),
            start_line: 1,
            end_line: 2,
        },
    }];

    snapshot
}

fn build_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, ReportInputs::default());

    build_view_data(&report, (snapshot, snapshot), extensions)
}
