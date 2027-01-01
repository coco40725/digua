//! 功能：執行和取消分析
//! 規則：取消分析會停掉它開的所有程式，之後可以再開始新的分析

#![cfg(unix)]

use std::process::Command;
use std::time::Duration;

use crate::fixtures::start_page::{cancel_analysis, run_review, start_held_analysis};
use crate::fixtures::start_page_fixture::{StartPageFixture, TestResult, load_settled_analysis};

/// extractor 跑到一半按取消，狀態變成已取消；再分析一次可以正常跑完
#[test]
fn canceling_stops_the_held_extractor_and_another_analysis_can_start() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let running = start_held_analysis(&fixture, &server.address, false).unwrap();
    let canceling = cancel_analysis(&server.address).unwrap();
    let canceled = load_settled_analysis(&server.address).unwrap();
    let calls_while_held = fixture.extractor_calls_file().exists();

    std::fs::remove_file(fixture.extractor_hold_file()).unwrap();

    let next = run_review(&fixture, &server.address).unwrap();

    assert_eq!(running["canceling"], false, "{running}");
    assert!(
        canceling["canceling"] == true || canceling["state"] == "canceled",
        "{canceling}"
    );
    assert_eq!(canceled["state"], "canceled", "{canceled}");
    assert_eq!(canceled["title"], "系統架構：feature/login");
    assert!(!calls_while_held);
    assert_eq!(next["state"], "finished", "{next}");
}

/// extractor 自己又開了一個程式，取消後那個程式也停掉
#[test]
fn canceling_also_stops_the_programs_the_extractor_started() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();

    start_held_analysis(&fixture, &server.address, false).unwrap();

    let child_process_id = wait_extractor_child(&fixture).unwrap();
    let was_running = is_process_running(&child_process_id).unwrap();

    cancel_analysis(&server.address).unwrap();

    assert!(was_running);
    assert!(wait_process_exit(&child_process_id).unwrap());
}

/// 沒有分析在跑時按取消，狀態不變
#[test]
fn canceling_when_nothing_runs_changes_nothing() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();

    assert_eq!(cancel_analysis(&server.address).unwrap()["state"], "idle");
}

fn wait_extractor_child(fixture: &StartPageFixture) -> TestResult<String> {
    for _ in 0..200 {
        let recorded = std::fs::read_to_string(fixture.extractor_child_file()).unwrap_or_default();

        if recorded.ends_with('\n') {
            return Ok(recorded.trim().to_owned());
        }

        std::thread::sleep(Duration::from_millis(50));
    }

    Err("the extractor started no child".into())
}

fn is_process_running(process_id: &str) -> TestResult<bool> {
    let output = Command::new("ps")
        .args(["-o", "stat=", "-p", process_id])
        .output()?;
    let process_state = String::from_utf8_lossy(&output.stdout).trim().to_owned();

    Ok(!process_state.is_empty() && !process_state.starts_with('Z'))
}

fn wait_process_exit(process_id: &str) -> TestResult<bool> {
    for _ in 0..100 {
        if !is_process_running(process_id)? {
            return Ok(true);
        }

        std::thread::sleep(Duration::from_millis(50));
    }

    Ok(false)
}
