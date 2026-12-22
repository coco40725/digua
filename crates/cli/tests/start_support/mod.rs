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
        let root_folder = std::fs::canonicalize(root.path())?;
        let repository = root_folder.join("shop");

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
        let extractor = self.extractor_file();
        let calls_file = self.extractor_calls_file();
        let script = format!(
            "#!/bin/sh\ncase \"$1\" in --*) cat '{}' 2>/dev/null; exit 0;; esac\ncat > /dev/null\nif [ -e '{}' ]; then sleep 120 > /dev/null 2>&1 & echo $! > '{}'; fi\nwhile [ -e '{}' ]; do sleep 0.05; done\n[ -z \"$!\" ] || kill $!\necho call >> '{}'\nprintf '%s' '{EMPTY_SNAPSHOT}'\n",
            self.runtime_version_file().display(),
            self.extractor_hold_file().display(),
            self.extractor_child_file().display(),
            self.extractor_hold_file().display(),
            calls_file.display()
        );

        std::fs::write(&runtime, script)?;
        std::fs::set_permissions(&runtime, std::fs::Permissions::from_mode(0o755))?;

        if !extractor.exists() {
            std::fs::write(&extractor, "")?;
        }

        Ok((runtime, extractor))
    }

    pub fn extractor_file(&self) -> PathBuf {
        self.root.path().join("fake-extractor.cjs")
    }

    pub fn runtime_version_file(&self) -> PathBuf {
        self.root.path().join("runtime-version")
    }

    pub fn extractor_hold_file(&self) -> PathBuf {
        self.root.path().join("extractor-hold")
    }

    pub fn extractor_child_file(&self) -> PathBuf {
        self.root.path().join("extractor-child")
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
        self.start_server_passing(extra_variables, &[])
    }

    pub fn start_server_passing(
        &self,
        extra_variables: &[(&str, &Path)],
        extra_arguments: &[&str],
    ) -> TestResult<RunningServer> {
        let (runtime, _) = self.write_fake_extractor()?;
        let mut command = self.create_server_command(extra_variables, extra_arguments)?;

        command.env("DIGUA_DOTNET", &runtime);

        spawn_server(command)
    }

    pub fn start_server_lacking_dotnet(&self) -> TestResult<RunningServer> {
        let tools = self.root.path().join("tools");
        let home = self.root.path().join("home");

        link_programs(&tools, &["git", "cat"])?;
        std::fs::create_dir_all(&home)?;

        let extractor = self.extractor_file();
        let missing_dotnet = self.root.path().join("missing/dotnet");
        let mut command = self.create_server_command(
            &[
                ("PATH", &tools),
                ("HOME", &home),
                ("DIGUA_CSHARP_EXTRACTOR", &extractor),
                ("DIGUA_DOTNET", &missing_dotnet),
            ],
            &[],
        )?;

        command.env_remove("DOTNET_ROOT");

        spawn_server(command)
    }

    pub fn run_analyze(&self, report_folder: &Path) -> TestResult<()> {
        let (runtime, extractor) = self.write_fake_extractor()?;
        let status = Command::new(env!("CARGO_BIN_EXE_digua"))
            .args(["analyze", "--base", "main", "--head", "feature/login"])
            .arg("--repo")
            .arg(&self.repository)
            .arg("--typescript-extractor")
            .arg(extractor)
            .arg("--out")
            .arg(report_folder)
            .env("DIGUA_NODE", runtime)
            .stdout(Stdio::null())
            .status()?;

        if status.success() {
            return Ok(());
        }

        Err("digua analyze failed".into())
    }

    fn create_server_command(
        &self,
        extra_variables: &[(&str, &Path)],
        extra_arguments: &[&str],
    ) -> TestResult<Command> {
        let (runtime, extractor) = self.write_fake_extractor()?;
        let mut command = Command::new(env!("CARGO_BIN_EXE_digua"));

        command
            .args(["serve", "--port", "0"])
            .args(extra_arguments)
            .envs(extra_variables.iter().copied())
            .env("XDG_CONFIG_HOME", self.root.path().join("config"))
            .env("XDG_CACHE_HOME", self.root.path().join("cache"))
            .env("DIGUA_NODE", &runtime)
            .env("DIGUA_TYPESCRIPT_EXTRACTOR", extractor)
            .stdout(Stdio::piped());

        Ok(command)
    }
}

fn spawn_server(mut command: Command) -> TestResult<RunningServer> {
    let mut child = command.spawn()?;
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

pub fn link_programs(folder: &Path, program_names: &[&str]) -> TestResult<()> {
    std::fs::create_dir_all(folder)?;

    for program_name in program_names {
        let program = find_on_path(program_name).ok_or("program is not on PATH")?;

        std::os::unix::fs::symlink(program, folder.join(program_name))?;
    }

    Ok(())
}

fn find_on_path(program_name: &str) -> Option<PathBuf> {
    let search_path = std::env::var_os("PATH")?;

    std::env::split_paths(&search_path)
        .map(|folder| folder.join(program_name))
        .find(|candidate| candidate.is_file())
}

impl StartPageFixture {
    pub fn origin(&self) -> PathBuf {
        self.root.path().join("origin.git")
    }

    pub fn add_origin(&self) -> TestResult<()> {
        let origin = self.origin();
        let origin_text = origin.to_string_lossy().into_owned();

        run_git(
            self.root.path(),
            &["init", "--quiet", "--bare", &origin_text],
        )?;
        run_git(&self.repository, &["remote", "add", "origin", &origin_text])?;
        run_git(
            &self.repository,
            &["push", "--quiet", "origin", "main", "feature/login"],
        )?;

        run_git(&self.repository, &["fetch", "--quiet", "origin"])
    }

    pub fn push_new_commits(&self, target_ref: &str, count: usize) -> TestResult<()> {
        let pusher = self.root.path().join("pusher");
        let origin_text = self.origin().to_string_lossy().into_owned();

        if !pusher.exists() {
            run_git(
                self.root.path(),
                &["clone", "--quiet", &origin_text, "pusher"],
            )?;
        }

        run_git(&pusher, &["fetch", "--quiet", "origin", target_ref])?;
        run_git(&pusher, &["checkout", "--quiet", "--detach", "FETCH_HEAD"])?;

        for index in 0..count {
            std::fs::write(
                pusher.join("src/order.ts"),
                format!("export const total = {index};\n"),
            )?;
            run_git(
                &pusher,
                &["commit", "--quiet", "--allow-empty", "-am", "later"],
            )?;
        }

        let refspec = format!("HEAD:{target_ref}");

        run_git(&pusher, &["push", "--quiet", "origin", &refspec])
    }
}

pub fn read_commit(repository: &Path, revision: &str) -> TestResult<String> {
    let output = Command::new("git")
        .arg("-C")
        .arg(repository)
        .args(["rev-parse", revision])
        .output()?;

    Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

pub fn load_settled_freshness(address: &str) -> TestResult<Value> {
    let started = Instant::now();

    loop {
        let freshness = read_json(address, "/api/freshness")?;

        if freshness["checking"] != true || started.elapsed() > ANALYSIS_TIMEOUT {
            return Ok(freshness);
        }

        std::thread::sleep(Duration::from_millis(100));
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

pub fn load_analysis_running_extractor(address: &str) -> TestResult<Value> {
    let started = Instant::now();

    loop {
        let analysis = read_json(address, "/api/analysis")?;
        let is_extracting = analysis["step"].is_string() && analysis["step"] != "export";

        if is_extracting || started.elapsed() > ANALYSIS_TIMEOUT {
            return Ok(analysis);
        }

        std::thread::sleep(Duration::from_millis(50));
    }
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
