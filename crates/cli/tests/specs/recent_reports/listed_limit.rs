//! 功能：最近開過的報告
//! 規則：每個專案最多列最近的 8 份報告

#![cfg(unix)]

use std::path::{Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};

use serde_json::{Value, json};

use crate::fixtures::start_page::run_review;
use crate::fixtures::start_page_fixture::{StartPageFixture, TestResult, send_request};

/// 做了 9 份，最舊的 `mr-1` 不列，最新的 `mr-9` 排第一
#[test]
fn the_oldest_of_nine_reports_is_not_listed() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();

    run_review(&fixture, &server.address).unwrap();
    replace_reports(&fixture, 9).unwrap();

    let project = json!({ "path": fixture.repository });
    let (_, body) = send_request(&server.address, "POST", "/api/reports", Some(&project)).unwrap();
    let listed: Value = serde_json::from_str(&body).unwrap();
    let labels: Vec<&str> = listed
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|report| report["label"].as_str())
        .collect();

    assert_eq!(
        labels,
        [
            "mr-9", "mr-8", "mr-7", "mr-6", "mr-5", "mr-4", "mr-3", "mr-2"
        ]
    );
}

fn replace_reports(fixture: &StartPageFixture, count: u64) -> TestResult<()> {
    let reports = fixture.root.path().join("cache/digua/reports");
    let project_folder = find_first_folder(&reports)?;
    let finished = find_first_folder(&project_folder)?;

    for index in 1..=count {
        write_copy(
            &finished,
            &project_folder.join(format!("mr-{index}")),
            index,
        )?;
    }

    Ok(std::fs::remove_dir_all(finished)?)
}

fn find_first_folder(parent: &Path) -> TestResult<PathBuf> {
    let first = std::fs::read_dir(parent)?.next().ok_or("no folder")??;

    Ok(first.path())
}

fn write_copy(finished: &Path, copy: &Path, minutes: u64) -> TestResult<()> {
    let saved_at = UNIX_EPOCH + Duration::from_secs(1_700_000_000 + minutes * 60);

    std::fs::create_dir_all(copy)?;

    for name in ["source.json", "view-data.json"] {
        std::fs::copy(finished.join(name), copy.join(name))?;
    }

    let source_file = std::fs::File::options()
        .write(true)
        .open(copy.join("source.json"))?;

    Ok(source_file.set_modified(saved_at)?)
}
