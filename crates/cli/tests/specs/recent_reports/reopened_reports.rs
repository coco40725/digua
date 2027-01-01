//! 功能：最近開過的報告
//! 規則：清單上的報告可以再打開，而且只能打開清單裡有的

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page_fixture::{
    StartPageFixture, load_settled_analysis, read_json, send_request,
};

/// 做好的報告列在專案底下，點了可以再打開；要求打開 `../elsewhere` 會被拒絕
#[test]
fn a_finished_report_is_listed_for_its_project_and_opens_again_by_label() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();
    load_settled_analysis(&server.address).unwrap();

    let project = json!({ "path": fixture.repository });
    let (_, listed_body) =
        send_request(&server.address, "POST", "/api/reports", Some(&project)).unwrap();
    let listed: Value = serde_json::from_str(&listed_body).unwrap();
    let label = listed[0]["label"].clone();
    let (opened, _) = send_request(
        &server.address,
        "POST",
        "/api/reports/open",
        Some(&json!({ "path": fixture.repository, "label": label })),
    )
    .unwrap();
    let (missing, _) = send_request(
        &server.address,
        "POST",
        "/api/reports/open",
        Some(&json!({ "path": fixture.repository, "label": "../elsewhere" })),
    )
    .unwrap();

    assert_eq!(listed[0]["title"], "main → feature/login", "{listed}");
    assert_eq!(listed[0]["architecture_only"], false);
    assert_eq!(listed[0]["summary"]["added"], 0, "{listed}");
    assert!(listed[0]["summary"]["tables"].is_u64(), "{listed}");
    assert_eq!(opened, 200);
    assert_eq!(missing, 404);
}

/// 再打開後，仍知道比的是 `main` 和 `feature/login`
#[test]
fn a_report_opened_again_tells_the_page_which_branches_it_compares() {
    let fixture = StartPageFixture::new().unwrap();
    let analyzing_server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });

    send_request(
        &analyzing_server.address,
        "POST",
        "/api/analysis",
        Some(&job),
    )
    .unwrap();
    load_settled_analysis(&analyzing_server.address).unwrap();

    let reopening_server = fixture.start_server().unwrap();
    let project = json!({ "path": fixture.repository });
    let (_, listed_body) = send_request(
        &reopening_server.address,
        "POST",
        "/api/reports",
        Some(&project),
    )
    .unwrap();
    let listed: Value = serde_json::from_str(&listed_body).unwrap();
    let opening = json!({ "path": fixture.repository, "label": listed[0]["label"] });

    send_request(
        &reopening_server.address,
        "POST",
        "/api/reports/open",
        Some(&opening),
    )
    .unwrap();

    let session = read_json(&reopening_server.address, "/api/session").unwrap();

    assert_eq!(session["report"]["base"], "main", "{session}");
    assert_eq!(session["report"]["head"], "feature/login", "{session}");
}
