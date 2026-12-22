#![allow(clippy::disallowed_methods, clippy::disallowed_types)]
#![cfg(unix)]

mod start_support;

use std::path::Path;
use std::process::Command;
use std::time::Duration;

use serde_json::{Value, json};
use start_support::{
    StartPageFixture, TestResult, load_analysis_running_extractor, load_settled_analysis,
    read_json, run_git, send_request, send_request_headers,
};

#[test]
fn a_project_is_checked_and_remembered() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let plain_folder = fixture.root.path().join("not-a-repo");

    std::fs::create_dir_all(&plain_folder).unwrap();

    let (refused, refused_message) = send_request(
        &server.address,
        "POST",
        "/api/projects",
        Some(&json!({ "path": plain_folder })),
    )
    .unwrap();
    let (added, added_body) = send_request(
        &server.address,
        "POST",
        "/api/projects",
        Some(&json!({ "path": fixture.repository.join("src") })),
    )
    .unwrap();
    let projects = read_json(&server.address, "/api/projects").unwrap();
    let added_project: Value = serde_json::from_str(&added_body).unwrap();

    assert_eq!(refused, 400);
    assert!(
        refused_message.ends_with("is not inside a git repository"),
        "{refused_message}"
    );
    assert_eq!(added, 200, "{added_body}");
    assert_eq!(added_project["name"], "shop");
    assert_eq!(projects["projects"][0]["path"], json!(fixture.repository));
    assert!(
        fixture
            .root
            .path()
            .join("config/digua/projects.json")
            .is_file()
    );
    assert!(projects["extractors"]["typescript"].is_string());
}

#[test]
fn folders_are_browsed_from_a_given_folder_and_a_relative_one_is_refused() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let root_folder = fixture.repository.parent().unwrap();

    let (listed, listed_body) = send_request(
        &server.address,
        "POST",
        "/api/folders",
        Some(&json!({ "path": root_folder })),
    )
    .unwrap();
    let (refused, _) = send_request(
        &server.address,
        "POST",
        "/api/folders",
        Some(&json!({ "path": "shop" })),
    )
    .unwrap();
    let listing: Value = serde_json::from_str(&listed_body).unwrap();
    let shop = listing["folders"]
        .as_array()
        .unwrap()
        .iter()
        .find(|child_folder| child_folder["name"] == "shop")
        .unwrap();

    assert_eq!(listed, 200, "{listed_body}");
    assert_eq!(listing["path"], json!(root_folder));
    assert_eq!(shop["is_repository"], true);
    assert_eq!(shop["path"], json!(fixture.repository));
    assert_eq!(refused, 400);
}

#[test]
fn a_repo_git_does_not_trust_is_offered_for_trust_and_added_once_trusted() {
    let fixture = StartPageFixture::new().unwrap();
    let home = fixture.root.path().join("home");

    let global_config = home.join(".gitconfig");

    std::fs::create_dir_all(&home).unwrap();

    let server = fixture
        .start_server_using(&[
            ("HOME", &home),
            ("GIT_CONFIG_GLOBAL", &global_config),
            ("GIT_CONFIG_NOSYSTEM", Path::new("1")),
            ("GIT_TEST_ASSUME_DIFFERENT_OWNER", Path::new("1")),
        ])
        .unwrap();
    let picked = json!({ "path": fixture.repository.join("src") });

    let (refused, refused_body) =
        send_request(&server.address, "POST", "/api/projects", Some(&picked)).unwrap();
    let (trusted, trusted_body) = send_request(
        &server.address,
        "POST",
        "/api/trusted-repositories",
        Some(&picked),
    )
    .unwrap();
    let refusal: Value = serde_json::from_str(&refused_body).unwrap();
    let git_config = std::fs::read_to_string(home.join(".gitconfig")).unwrap();
    let projects = read_json(&server.address, "/api/projects").unwrap();

    assert_eq!(refused, 409, "{refused_body}");
    assert_eq!(refusal["untrusted_repository"], json!(fixture.repository));
    assert_eq!(trusted, 200, "{trusted_body}");
    assert!(
        git_config.contains(&format!("directory = {}", fixture.repository.display())),
        "{git_config}"
    );
    assert_eq!(projects["projects"][0]["path"], json!(fixture.repository));
}

#[test]
fn a_folder_outside_any_repo_is_not_trusted() {
    let fixture = StartPageFixture::new().unwrap();
    let home = fixture.root.path().join("home");
    let plain_folder = fixture.root.path().join("not-a-repo");

    std::fs::create_dir_all(&home).unwrap();
    std::fs::create_dir_all(&plain_folder).unwrap();

    let server = fixture.start_server_using(&[("HOME", &home)]).unwrap();

    let (refused, _) = send_request(
        &server.address,
        "POST",
        "/api/trusted-repositories",
        Some(&json!({ "path": plain_folder })),
    )
    .unwrap();

    assert_eq!(refused, 400);
    assert!(!home.join(".gitconfig").exists());
}

#[test]
fn a_repo_without_a_forge_lists_its_branches_and_a_default_base() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let (status, body) = send_request(
        &server.address,
        "POST",
        "/api/changes",
        Some(&json!({ "path": fixture.repository })),
    )
    .unwrap();
    let listing: Value = serde_json::from_str(&body).unwrap();

    assert_eq!(status, 200, "{body}");
    assert_eq!(listing["forge"], "other");
    assert_eq!(listing["forge_status"], "unsupported");
    assert_eq!(listing["branches"], json!(["feature/login", "main"]));
    assert_eq!(listing["default_base"], "main");
}

#[test]
fn an_analysis_opens_its_report_and_the_same_commits_reuse_it() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });
    let before = read_json(&server.address, "/api/session").unwrap();
    let (accepted, _) = send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();
    let first = load_settled_analysis(&server.address).unwrap();
    let session = read_json(&server.address, "/api/session").unwrap();
    let (report_status, _) = send_request(&server.address, "GET", "/api/report", None).unwrap();

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();

    let second = load_settled_analysis(&server.address).unwrap();

    assert_eq!(before["report"], Value::Null);
    assert_eq!(accepted, 202);
    assert_eq!(first["state"], "finished", "{first}");
    assert_eq!(first["reused"], false);
    assert_eq!(session["report"]["title"], "main → feature/login");
    assert_eq!(session["report"]["base"], "main");
    assert_eq!(session["report"]["head"], "feature/login");
    assert_eq!(report_status, 200);
    assert_eq!(second["reused"], true);
}

#[test]
fn a_branch_that_does_not_exist_fails_with_the_git_message() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "no-such-branch",
        "merge_request": null,
        "title": "broken",
    });

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();

    let failed = load_settled_analysis(&server.address).unwrap();
    let (report_status, _) = send_request(&server.address, "GET", "/api/report", None).unwrap();

    assert_eq!(failed["state"], "failed");
    assert!(
        failed["message"]
            .as_str()
            .unwrap()
            .contains("no-such-branch is not in the repository"),
        "{failed}"
    );
    assert_eq!(report_status, 409);
}

#[test]
fn an_architecture_view_reads_one_revision_once_and_a_review_reads_only_the_revision_it_lacks() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let architecture_job = json!({
        "repository": fixture.repository,
        "base": "feature/login",
        "head": "feature/login",
        "merge_request": null,
        "title": "系統架構：feature/login",
        "architecture_only": true,
    });
    let review_job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });

    let architecture_calls =
        count_extractor_calls(&fixture, &server.address, &architecture_job).unwrap();
    let (_, report_body) = send_request(&server.address, "GET", "/api/report", None).unwrap();
    let report: Value = serde_json::from_str(&report_body).unwrap();
    let review_calls = count_extractor_calls(&fixture, &server.address, &review_job).unwrap();

    assert_eq!(report["base"], report["head"]);
    assert!(architecture_calls > 0);
    assert_eq!(review_calls, architecture_calls);
}

#[test]
fn analyzing_again_on_purpose_reads_both_revisions_even_when_they_were_saved() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let review_job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });
    let forced_job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
        "force": true,
    });

    let first_calls = count_extractor_calls(&fixture, &server.address, &review_job).unwrap();
    let forced_calls = count_extractor_calls(&fixture, &server.address, &forced_job).unwrap();

    assert!(first_calls > 0);
    assert_eq!(forced_calls, first_calls);
}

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

fn start_held_analysis(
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

fn cancel_analysis(server_address: &str) -> TestResult<Value> {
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

#[test]
fn canceling_when_nothing_runs_changes_nothing() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();

    assert_eq!(cancel_analysis(&server.address).unwrap()["state"], "idle");
}

fn count_extractor_calls(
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

fn run_context_outside_the_panel(
    fixture: &StartPageFixture,
) -> Result<std::process::Output, String> {
    std::process::Command::new(env!("CARGO_BIN_EXE_digua"))
        .arg("context")
        .env("XDG_CACHE_HOME", fixture.root.path().join("cache"))
        .env_remove("DIGUA_SERVE_STATE")
        .output()
        .map_err(|error| error.to_string())
}

#[test]
fn commands_without_report_follow_the_report_the_start_page_opens() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });
    let before = run_context_outside_the_panel(&fixture).unwrap();

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();
    load_settled_analysis(&server.address).unwrap();

    let after = run_context_outside_the_panel(&fixture).unwrap();
    let context: Value = serde_json::from_slice(&after.stdout).unwrap();
    let report_folder = Path::new(context["report"].as_str().unwrap());

    assert_eq!(before.status.code(), Some(1));
    assert_eq!(after.status.code(), Some(0));
    assert!(report_folder.starts_with(fixture.root.path().join("cache/digua/reports")));
    assert!(report_folder.join("view-data.json").is_file());
}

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

#[test]
fn reusing_a_report_from_an_older_digua_fills_in_its_summary() {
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
    let label = listed[0]["label"].as_str().unwrap().to_owned();
    let source_path = find_report_source(&fixture, &label).unwrap();
    let mut old_source: Value =
        serde_json::from_str(&std::fs::read_to_string(&source_path).unwrap()).unwrap();

    old_source.as_object_mut().unwrap().remove("summary");
    std::fs::write(&source_path, old_source.to_string()).unwrap();
    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();

    let reused = load_settled_analysis(&server.address).unwrap();
    let (_, relisted_body) =
        send_request(&server.address, "POST", "/api/reports", Some(&project)).unwrap();
    let relisted: Value = serde_json::from_str(&relisted_body).unwrap();

    assert_eq!(reused["reused"], true, "{reused}");
    assert!(relisted[0]["summary"].is_object(), "{relisted}");
}

fn find_report_source(fixture: &StartPageFixture, label: &str) -> TestResult<std::path::PathBuf> {
    let reports = fixture.root.path().join("cache/digua/reports");

    for project in std::fs::read_dir(reports)? {
        let candidate = project?.path().join(label).join("source.json");

        if candidate.is_file() {
            return Ok(candidate);
        }
    }

    Err(format!("no source.json for {label}").into())
}

#[test]
fn a_page_in_chinese_gets_failure_messages_in_chinese_and_others_in_english() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let outside = json!({ "path": fixture.root.path() });
    let send = |headers: &str| {
        send_request_headers(
            &server.address,
            "POST",
            "/api/projects",
            Some(&outside),
            headers,
        )
        .unwrap()
        .1
    };

    let chosen_chinese = send("Cookie: digua.locale=zh-TW\r\n");
    let browser_chinese = send("Accept-Language: zh-TW,zh;q=0.9\r\n");
    let chosen_english = send("Cookie: digua.locale=en\r\nAccept-Language: zh-TW\r\n");
    let unspecified = send("");

    assert!(
        chosen_chinese.ends_with("不在 git repo 裡"),
        "{chosen_chinese}"
    );
    assert!(
        browser_chinese.ends_with("不在 git repo 裡"),
        "{browser_chinese}"
    );
    assert!(
        chosen_english.ends_with("is not inside a git repository"),
        "{chosen_english}"
    );
    assert!(
        unspecified.ends_with("is not inside a git repository"),
        "{unspecified}"
    );
}

#[test]
fn the_start_page_lists_what_was_found_without_the_port_it_already_holds() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let setup = read_json(&server.address, "/api/doctor").unwrap();
    let checks = setup["checks"].as_array().unwrap();
    let ids: Vec<&str> = checks
        .iter()
        .map(|check| check["id"].as_str().unwrap())
        .collect();
    let find_check = |id: &str| {
        checks
            .iter()
            .find(|check| check["id"] == id)
            .cloned()
            .unwrap()
    };

    assert_eq!(
        ids,
        [
            "git",
            "dotnet",
            "node",
            "cache",
            "csharp-extractor",
            "typescript-extractor"
        ]
    );
    assert_eq!(find_check("git")["available"], true);
    assert_eq!(find_check("typescript-extractor")["available"], true);
    assert_eq!(find_check("cache")["purpose"], "Reports are saved here.");
    assert_eq!(find_check("cache")["hint"], Value::Null);
    assert_eq!(
        find_check("cache")["found"],
        fixture
            .root
            .path()
            .join("cache/digua")
            .display()
            .to_string()
    );
}

fn run_review(fixture: &StartPageFixture, server_address: &str) -> TestResult<Value> {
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

#[test]
fn a_repo_without_csharp_projects_is_analyzed_when_dotnet_is_missing() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server_lacking_dotnet().unwrap();

    let finished = run_review(&fixture, &server.address).unwrap();

    assert_eq!(finished["state"], "finished", "{finished}");
}

#[test]
fn a_csharp_repo_fails_before_extracting_and_says_how_to_install_dotnet() {
    let fixture = StartPageFixture::new().unwrap();
    let project = fixture.repository.join("src/Shop.csproj");

    std::fs::write(&project, "<Project Sdk=\"Microsoft.NET.Sdk\" />\n").unwrap();
    run_git(&fixture.repository, &["add", "."]).unwrap();
    run_git(&fixture.repository, &["commit", "--quiet", "-m", "csharp"]).unwrap();

    let server = fixture.start_server_lacking_dotnet().unwrap();
    let failed = run_review(&fixture, &server.address).unwrap();
    let message = failed["message"].as_str().unwrap_or_default();

    assert_eq!(failed["state"], "failed", "{failed}");
    assert!(
        message.starts_with(
            ".NET SDK was not found, and this repo needs it: it has C# projects (src/Shop.csproj).\nInstall .NET SDK: "
        ),
        "{message}"
    );
    assert!(!fixture.extractor_calls_file().exists());
}
