#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page_fixture::{
    StartPageFixture, TestResult, load_analysis_running_extractor, load_settled_analysis,
    send_request,
};

pub fn start_held_analysis(
    fixture: &StartPageFixture,
    server_address: &str,
    force: bool,
) -> TestResult<Value> {
    let job = json!({
        "repository": fixture.repository,
        "base": "feature/login",
        "head": "feature/login",
        "merge_request": null,
        "title": "系統架構：feature/login",
        "architecture_only": true,
        "force": force,
    });

    std::fs::write(fixture.extractor_hold_file(), "")?;
    send_request(server_address, "POST", "/api/analysis", Some(&job))?;

    load_analysis_running_extractor(server_address)
}

pub fn cancel_analysis(server_address: &str) -> TestResult<Value> {
    let (status, body) = send_request(
        server_address,
        "POST",
        "/api/analysis/cancel",
        Some(&json!({})),
    )?;

    if status != 200 {
        return Err(format!("canceling answered {status}: {body}").into());
    }

    Ok(serde_json::from_str(&body)?)
}

pub fn count_extractor_calls(
    fixture: &StartPageFixture,
    address: &str,
    job: &Value,
) -> TestResult<usize> {
    let calls_file = fixture.extractor_calls_file();

    std::fs::write(&calls_file, "")?;
    send_request(address, "POST", "/api/analysis", Some(job))?;

    let finished = load_settled_analysis(address)?;

    if finished["state"] != "finished" {
        return Err(format!("the analysis did not finish: {finished}").into());
    }

    Ok(std::fs::read_to_string(calls_file)?.lines().count())
}

pub fn run_review(fixture: &StartPageFixture, server_address: &str) -> TestResult<Value> {
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });

    send_request(server_address, "POST", "/api/analysis", Some(&job))?;

    load_settled_analysis(server_address)
}
