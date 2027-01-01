//! 功能：執行和取消分析
//! 規則：用指令分析到已有報告的資料夾時，清掉對不上的來源紀錄，不動別人的檔案

#![cfg(unix)]

use crate::fixtures::start_page_fixture::StartPageFixture;

const START_PAGE_SOURCE: &str =
    r#"{"title":"main → feature/login","base_sha":"aaa","head_sha":"bbb"}"#;

const UNRELATED_SOURCE: &str = r#"{"title":"not a digua file"}"#;

/// 資料夾裡有起始頁留下的 `source.json`，重新產生報告後把它刪掉
#[test]
fn analyzing_into_a_start_page_report_drops_the_source_that_no_longer_matches() {
    let fixture = StartPageFixture::new().unwrap();
    let report = tempfile::tempdir().unwrap();
    let source_file = report.path().join("source.json");

    std::fs::write(&source_file, START_PAGE_SOURCE).unwrap();
    fixture.run_analyze(report.path()).unwrap();

    assert!(report.path().join("view-data.json").is_file());
    assert!(!source_file.exists());
}

/// 資料夾裡的 `source.json` 不是 digua 寫的，內容原封不動
#[test]
fn analyzing_into_a_folder_keeps_a_source_file_digua_did_not_write() {
    let fixture = StartPageFixture::new().unwrap();
    let report = tempfile::tempdir().unwrap();
    let source_file = report.path().join("source.json");

    std::fs::write(&source_file, UNRELATED_SOURCE).unwrap();
    fixture.run_analyze(report.path()).unwrap();

    assert!(report.path().join("view-data.json").is_file());
    assert_eq!(
        std::fs::read_to_string(&source_file).unwrap(),
        UNRELATED_SOURCE
    );
}
