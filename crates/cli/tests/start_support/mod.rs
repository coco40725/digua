#![allow(
    dead_code,
    clippy::disallowed_methods,
    clippy::disallowed_types,
    reason = "每個測試檔只用到其中幾個 helper"
)]

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use serde_json::Value;

const EMPTY_SNAPSHOT: &str = r#"{"schema_version":1,"revision":"x","extractor":{"id":"fake","version":"0"},"projects":[],"symbols":[],"edges":[],"db_access":[],"unresolved":[]}"#;
const ANALYSIS_TIMEOUT: Duration = Duration::from_secs(60);

mod running_server;

pub use running_server::RunningServer;

pub type TestResult<T> = Result<T, Box<dyn std::error::Error>>;

pub struct StartPageFixture {
    pub root: tempfile::TempDir,
    pub repository: PathBuf,
}

impl StartPageFixture {
    pub fn new() -> TestResult<Self> {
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
        let calls_file = self.extractor_calls_file();
        let script = format!(
            "#!/bin/sh\ncat > /dev/null\necho call >> '{}'\nprintf '%s' '{EMPTY_SNAPSHOT}'\n",
            calls_file.display()
        );

        std::fs::write(&runtime, script)?;
        std::fs::set_permissions(&runtime, std::fs::Permissions::from_mode(0o755))?;
        std::fs::write(&extractor, "")?;

        Ok((runtime, extractor))
    }

    pub fn extractor_calls_file(&self) -> PathBuf {
        self.root.path().join("extractor-calls")
    }

    pub fn start_server(&self) -> TestResult<RunningServer> {
        self.start_server_using(&[])
    }

    pub fn start_server_using(
        &self,
        extra_variables: &[(&str, &Path)],
    ) -> TestResult<RunningServer> {
        let (runtime, extractor) = self.write_fake_extractor()?;
        let mut child = Command::new(env!("CARGO_BIN_EXE_digua"))
            .args(["serve", "--port", "0"])
            .envs(extra_variables.iter().copied())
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

pub fn run_git(repository: &Path, arguments: &[&str]) -> TestResult<()> {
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

pub fn send_request(
    address: &str,
    method: &str,
    path: &str,
    body: Option<&Value>,
) -> TestResult<(u16, String)> {
    send_request_headers(address, method, path, body, "")
}

pub fn send_request_headers(
    address: &str,
    method: &str,
    path: &str,
    body: Option<&Value>,
    extra_headers: &str,
) -> TestResult<(u16, String)> {
    let body_text = body.map_or_else(String::new, Value::to_string);
    let request = format!(
        "{method} {path} HTTP/1.1\r\nHost: {address}\r\nContent-Type: application/json\r\n{extra_headers}Content-Length: {}\r\n\r\n{body_text}",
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

pub fn read_json(address: &str, path: &str) -> TestResult<Value> {
    let (status, body) = send_request(address, "GET", path, None)?;

    if status != 200 {
        return Err(format!("GET {path} answered {status}: {body}").into());
    }

    Ok(serde_json::from_str(&body)?)
}

pub fn load_settled_analysis(address: &str) -> TestResult<Value> {
    let started = Instant::now();

    loop {
        let analysis = read_json(address, "/api/analysis")?;

        if analysis["state"] != "running" || started.elapsed() > ANALYSIS_TIMEOUT {
            return Ok(analysis);
        }

        std::thread::sleep(Duration::from_millis(100));
    }
}
