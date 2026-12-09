#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use serde_json::{Value, json};

const EMPTY_SNAPSHOT: &str = r#"{"schema_version":1,"revision":"x","extractor":{"id":"fake","version":"0"},"projects":[],"symbols":[],"edges":[],"db_access":[],"unresolved":[]}"#;
const ANALYSIS_TIMEOUT: Duration = Duration::from_secs(60);

type TestResult<T> = Result<T, Box<dyn std::error::Error>>;

struct RunningServer {
    child: Child,
    address: String,
}

impl Drop for RunningServer {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

struct StartPageFixture {
    root: tempfile::TempDir,
    repository: PathBuf,
}

impl StartPageFixture {
    fn new() -> TestResult<Self> {
        let root = tempfile::tempdir()?;
        let repository = root.path().join("shop");

        std::fs::create_dir_all(repository.join("src"))?;
        run_git(&repository, &["init", "--quiet", "--initial-branch=main"])?;
        std::fs::write(repository.join("src/order.ts"), "export const total = 1;\n")?;
        run_git(&repository, &["add", "."])?;
        run_git(&repository, &["commit", "--quiet", "-m", "base"])?;
        run_git(&repository, &["checkout", "--quiet", "-b", "feature/login"])?;
        std::fs::write(repository.join("src/order.ts"), "export const total = 2;\n")?;
        run_git(&repository, &["commit", "--quiet", "-am", "head"])?;

        Ok(Self { root, repository })
    }

    fn write_fake_extractor(&self) -> TestResult<(PathBuf, PathBuf)> {
        let runtime = self.root.path().join("fake-node.sh");
        let extractor = self.root.path().join("fake-extractor.cjs");
        let script = format!("#!/bin/sh\ncat > /dev/null\nprintf '%s' '{EMPTY_SNAPSHOT}'\n");

        std::fs::write(&runtime, script)?;
        std::fs::set_permissions(&runtime, std::fs::Permissions::from_mode(0o755))?;
        std::fs::write(&extractor, "")?;

        Ok((runtime, extractor))
    }

    fn start_server(&self) -> TestResult<RunningServer> {
        let (runtime, extractor) = self.write_fake_extractor()?;
        let mut child = Command::new(env!("CARGO_BIN_EXE_digua"))
            .args(["serve", "--port", "0"])
            .env("XDG_CONFIG_HOME", self.root.path().join("config"))
            .env("XDG_CACHE_HOME", self.root.path().join("cache"))
            .env("DIGUA_NODE", &runtime)
            .env("DIGUA_DOTNET", &runtime)
            .env("DIGUA_TYPESCRIPT_EXTRACTOR", extractor)
            .stdout(Stdio::piped())
            .spawn()?;
        let stdout = child.stdout.take().ok_or("the server has no stdout")?;
        let mut first_line = String::new();

        BufReader::new(stdout).read_line(&mut first_line)?;

        let address = first_line
            .trim()
            .trim_start_matches("http://")
            .trim_end_matches('/')
            .to_owned();

        Ok(RunningServer { child, address })
    }
}

fn run_git(repository: &Path, arguments: &[&str]) -> TestResult<()> {
    let status = Command::new("git")
        .arg("-C")
        .arg(repository)
        .args([
            "-c",
            "user.name=digua",
            "-c",
            "user.email=digua@example.com",
        ])
        .args(arguments)
        .status()?;

    if status.success() {
        return Ok(());
    }

    Err(format!("git {arguments:?} failed").into())
}

fn send_request(
    address: &str,
    method: &str,
    path: &str,
    body: Option<&Value>,
) -> TestResult<(u16, String)> {
    let body_text = body.map_or_else(String::new, Value::to_string);
    let request = format!(
        "{method} {path} HTTP/1.1\r\nHost: {address}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body_text}",
        body_text.len()
    );
    let mut stream = TcpStream::connect(address)?;
    let mut response = String::new();

    stream.write_all(request.as_bytes())?;
    stream.read_to_string(&mut response)?;

    let (head, response_body) = response.split_once("\r\n\r\n").ok_or("no response head")?;
    let status_text = head.split_whitespace().nth(1).ok_or("no status code")?;

    Ok((status_text.parse()?, response_body.to_owned()))
}

fn read_json(address: &str, path: &str) -> TestResult<Value> {
    let (status, body) = send_request(address, "GET", path, None)?;

    if status != 200 {
        return Err(format!("GET {path} answered {status}: {body}").into());
    }

    Ok(serde_json::from_str(&body)?)
}

fn load_settled_analysis(address: &str) -> TestResult<Value> {
    let started = Instant::now();

    loop {
        let analysis = read_json(address, "/api/analysis")?;

        if analysis["state"] != "running" || started.elapsed() > ANALYSIS_TIMEOUT {
            return Ok(analysis);
        }

        std::thread::sleep(Duration::from_millis(100));
    }
}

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
        refused_message.ends_with("不在 git repo 裡"),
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
        "title": "feature/login → main",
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
    assert_eq!(session["report"]["title"], "feature/login → main");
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
            .contains("repo 裡找不到 no-such-branch"),
        "{failed}"
    );
    assert_eq!(report_status, 409);
}
