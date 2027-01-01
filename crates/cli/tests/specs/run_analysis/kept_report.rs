//! 功能：執行和取消分析
//! 規則：取消重新分析時，原本那份報告還在

#![cfg(unix)]

use serde_json::json;

use crate::fixtures::start_page::{cancel_analysis, start_held_analysis};
use crate::fixtures::start_page_fixture::{StartPageFixture, load_settled_analysis, send_request};

/// `feature/login` 的架構報告重新分析到一半取消，報告清單跟之前一樣
#[test]
fn canceling_a_rerun_keeps_the_report_made_before() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let project = json!({ "path": fixture.repository });

    start_held_analysis(&fixture, &server.address, false).unwrap();
    std::fs::remove_file(fixture.extractor_hold_file()).unwrap();
    load_settled_analysis(&server.address).unwrap();

    let list_reports =
        || send_request(&server.address, "POST", "/api/reports", Some(&project)).unwrap();
    let reports_before = list_reports();

    start_held_analysis(&fixture, &server.address, true).unwrap();
    cancel_analysis(&server.address).unwrap();

    let canceled = load_settled_analysis(&server.address).unwrap();

    assert_eq!(canceled["state"], "canceled", "{canceled}");
    assert!(reports_before.1.contains("系統架構：feature/login"));
    assert_eq!(list_reports(), reports_before);
}
