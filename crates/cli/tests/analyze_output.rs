#![allow(clippy::disallowed_methods, clippy::disallowed_types)]
#![cfg(unix)]

mod start_support;

use start_support::StartPageFixture;

const START_PAGE_SOURCE: &str =
    r#"{"title":"main → feature/login","base_sha":"aaa","head_sha":"bbb"}"#;
const UNRELATED_SOURCE: &str = r#"{"title":"not a digua file"}"#;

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
