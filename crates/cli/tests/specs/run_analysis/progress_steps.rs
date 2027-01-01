//! 功能：執行和取消分析
//! 規則：分析時看得到目前跑到哪一步

#![cfg(unix)]

use serde_json::json;

use crate::fixtures::start_page_fixture::{
    StartPageFixture, load_analysis_running_extractor, load_settled_analysis, send_request,
};

/// 列出匯出和讀各語言的步驟，並標出正在跑第一個 extractor
#[test]
fn reading_a_branch_lists_its_steps_and_names_the_first_extractor_while_it_runs() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let hold_file = fixture.extractor_hold_file();
    let job = json!({
        "repository": fixture.repository,
        "base": "feature/login",
        "head": "feature/login",
        "merge_request": null,
        "title": "系統架構：feature/login",
        "architecture_only": true,
    });

    std::fs::write(&hold_file, "").unwrap();
    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();

    let held = load_analysis_running_extractor(&server.address).unwrap();

    std::fs::remove_file(&hold_file).unwrap();

    let finished = load_settled_analysis(&server.address).unwrap();

    assert_eq!(held["stage"], "extract_head", "{held}");
    assert_eq!(held["steps"][0], "export");
    assert_eq!(held["step"], held["steps"][1]);
    assert!(
        held["steps"]
            .as_array()
            .unwrap()
            .contains(&json!("typescript"))
    );
    assert_eq!(finished["state"], "finished", "{finished}");
}
