use std::io::{BufRead, BufReader, IsTerminal, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use clap::Args;
use digua_core::ui_language::UiLanguage;

use crate::agent_docs::{write_agy_skill_dir, write_claude_plugin};
use crate::analysis_job::lock_state;
use crate::analyzer_fingerprint::AnalyzerFingerprint;
use crate::browser_launch::BrowserLaunch;
use crate::clock::read_utc_now;
use crate::extractor_paths::ExtractorPaths;
use crate::freshness_status::FreshnessStatus;
use crate::freshness_watch::FreshnessWatch;
use crate::http_request::HttpRequest;
use crate::http_response::HttpResponse;
use crate::report_session::ReportSession;
use crate::runner::load_runtime_version;
use crate::serve_registration::ServeRegistration;
use crate::start_session::StartSession;
use crate::terminal_command::TerminalCommand;
use crate::terminal_endpoint::TerminalEndpoint;
use crate::terminal_preset::TerminalPreset;
use crate::terminal_session::TerminalSession;
use crate::terminal_token::TerminalToken;
use crate::user_dirs::UserDirs;

const LISTEN_HOST: &str = "127.0.0.1";
const MAX_HEAD_BYTES: usize = 16 * 1024;
const MAX_BODY_BYTES: usize = 1024 * 1024;
const READ_TIMEOUT: Duration = Duration::from_secs(5);
#[cfg(not(windows))]
const SHELL_VARIABLE: &str = "SHELL";
#[cfg(windows)]
const SHELL_VARIABLE: &str = "COMSPEC";
const LAUNCHER_VARIABLE: &str = "DIGUA_LAUNCHER";
const NEEDS_DISPLAY: bool = cfg!(not(any(target_os = "macos", windows)));

type Responder = dyn Fn(&HttpRequest) -> HttpResponse;
type RepositoryLocator = dyn Fn() -> Option<PathBuf> + Send + Sync;

/// `digua serve`: open the viewer locally to read the report, focus the map, and save the selection back.
#[derive(Args)]
pub struct ServeCommand {
    /// The output folder of `digua analyze`; without it, a start page lets you pick a repo and MR.
    #[arg(long)]
    report: Option<PathBuf>,
    /// Port to listen on; 0 lets the system pick a free one.
    #[arg(long, default_value_t = 5310)]
    port: u16,
    /// Program and arguments for the viewer's terminal; without it, the viewer lets you choose an installed agent or your shell.
    #[arg(long, env = "DIGUA_TERMINAL_COMMAND")]
    terminal_command: Option<String>,
    /// Seconds between background checks of origin for new commits on the open report; 0 turns them off.
    #[arg(long, env = "DIGUA_FRESHNESS_INTERVAL", default_value_t = 300)]
    freshness_interval: u64,
    /// Don't open the browser; it also stays closed without a terminal, in CI or with `DIGUA_NO_OPEN` set.
    #[arg(long)]
    no_open: bool,
}

impl ServeCommand {
    pub fn run(&self, language: UiLanguage) -> Result<(String, u8), String> {
        let listener = TcpListener::bind((LISTEN_HOST, self.port))
            .map_err(|error| format!("{LISTEN_HOST}:{} could not be opened: {error}", self.port))?;
        let address = listener
            .local_addr()
            .map_err(|error| format!("the listening address is unknown: {error}"))?;
        let token = TerminalToken::generate()?;
        let registration = self.start_registration(address.port()).map(Arc::new);

        let url = format!("http://{address}/");

        show_launcher_notice(language);
        println!("{url}");
        std::io::stdout()
            .flush()
            .map_err(|error| format!("stdout could not be flushed: {error}"))?;
        self.open_browser(&url, language);

        let (respond, locate_repository) =
            self.create_responder(token.as_str(), registration.clone())?;
        let session = self.create_terminal_session(
            registration.as_deref(),
            create_directory_locator(locate_repository),
        );
        let terminal = TerminalEndpoint::new(token, address.port(), session);

        serve_requests(&listener, respond.as_ref(), &terminal);

        Ok((String::new(), 0))
    }
}

impl ServeCommand {
    fn open_browser(&self, url: &str, language: UiLanguage) {
        let launch = BrowserLaunch {
            requested: !self.no_open,
            is_interactive: std::io::stdout().is_terminal(),
            needs_display: NEEDS_DISPLAY,
        };

        if !launch.is_wanted(&|name| std::env::var_os(name)) {
            return;
        }

        if let Err(message) = BrowserLaunch::open(url) {
            let failure = language.select(
                format!(
                    "digua serve: the browser could not be opened ({message}); open {url} yourself"
                ),
                format!("digua serve：瀏覽器打不開（{message}），請自己打開 {url}"),
            );

            eprintln!("{failure}");
        }
    }

    fn start_registration(&self, port: u16) -> Option<ServeRegistration> {
        match create_registration(self.report.as_deref(), port) {
            Ok(registration) => Some(registration),
            Err(message) => {
                eprintln!("digua serve: commands in the terminal will need --report: {message}");

                None
            }
        }
    }

    fn create_responder(
        &self,
        page_token: &str,
        registration: Option<Arc<ServeRegistration>>,
    ) -> Result<(Box<Responder>, Box<RepositoryLocator>), String> {
        let freshness_interval =
            (self.freshness_interval > 0).then(|| Duration::from_secs(self.freshness_interval));

        if let Some(report_directory) = self.report.clone() {
            let respond = create_report_responder(
                report_directory,
                page_token.to_owned(),
                freshness_interval,
            );

            return Ok((respond, Box::new(|| None)));
        }

        let start_session =
            create_start_session(page_token.to_owned(), registration, freshness_interval)?;
        let start_state = start_session.shared_state();
        let locate_repository: Box<RepositoryLocator> = Box::new(move || {
            lock_state(&start_state)
                .opened_report
                .as_ref()
                .map(|report| report.repository.clone())
        });
        let respond: Box<Responder> =
            Box::new(move |request| start_session.route(request, &read_utc_now()));

        Ok((respond, locate_repository))
    }

    fn create_terminal_session(
        &self,
        registration: Option<&ServeRegistration>,
        locate_directory: Box<dyn Fn() -> PathBuf + Send + Sync>,
    ) -> TerminalSession {
        let search_path = std::env::var_os("PATH");
        let user_shell = std::env::var_os(SHELL_VARIABLE);
        let presets = TerminalPreset::list_available(search_path.as_deref(), user_shell.as_deref());
        let plugin_folder = registration.map(ServeRegistration::plugin_folder);
        let agy_dirs = list_agy_directories(registration);
        let environment = registration
            .map_or_default(|registered| registered.list_terminal_variables(search_path.as_ref()));
        let initial_command = self.terminal_command.as_deref().and_then(|line| {
            TerminalCommand::build_runtime(line, plugin_folder.as_deref(), &agy_dirs, &environment)
                .ok()
        });
        let resolve_command = move |line: &str| {
            TerminalCommand::build_runtime(line, plugin_folder.as_deref(), &agy_dirs, &environment)
        };

        TerminalSession::new(
            initial_command,
            presets,
            Box::new(resolve_command),
            locate_directory,
        )
    }
}

fn list_agy_directories(registration: Option<&ServeRegistration>) -> Vec<PathBuf> {
    let mut folders = Vec::new();

    if let Some(registered) = registration {
        folders.push(registered.agy_folder());
    }

    if let Ok(user_dirs) = UserDirs::load()
        && !folders.contains(&user_dirs.cache)
    {
        folders.push(user_dirs.cache);
    }

    if let Ok(executable) = std::env::current_exe()
        && let Some(parent) = executable.parent()
    {
        let exe_dir = parent.to_path_buf();

        if !folders.contains(&exe_dir) {
            folders.push(exe_dir);
        }
    }

    folders
}

fn show_launcher_notice(language: UiLanguage) {
    if std::env::var_os(LAUNCHER_VARIABLE).is_none_or(|value| value.is_empty()) {
        return;
    }

    println!(
        "{}",
        language.select(
            "digua is running. Closing this window stops digua.",
            "digua 正在執行，關掉這個視窗就會停止 digua。",
        )
    );
}

fn create_registration(report: Option<&Path>, port: u16) -> Result<ServeRegistration, String> {
    let user_dirs = UserDirs::load()?;
    let executable = std::env::current_exe()
        .map_err(|error| format!("the digua executable could not be located: {error}"))?;
    let report_folder = report
        .map(std::path::absolute)
        .transpose()
        .map_err(|error| format!("the report folder could not be resolved: {error}"))?;
    let registration = ServeRegistration::create(
        &user_dirs.serve_folder(),
        port,
        report_folder.as_deref(),
        &executable,
    )?;

    write_claude_plugin(&registration.plugin_folder())?;
    write_agy_skill_dir(&registration.agy_folder())?;

    Ok(registration)
}

fn create_report_responder(
    report_directory: PathBuf,
    page_token: String,
    freshness_interval: Option<Duration>,
) -> Box<Responder> {
    let freshness = FreshnessWatch::new(
        Arc::new(Mutex::new(FreshnessStatus::default())),
        Arc::new(Mutex::new(())),
        freshness_interval,
    );
    let report_session = ReportSession::new(report_directory, page_token, freshness);

    Box::new(move |request| report_session.route(request, &read_utc_now()))
}

fn create_directory_locator(
    locate_repository: Box<RepositoryLocator>,
) -> Box<dyn Fn() -> PathBuf + Send + Sync> {
    let launch_directory = std::env::current_dir()
        .ok()
        .or_else(|| UserDirs::load_home().map(PathBuf::from))
        .unwrap_or_else(|| PathBuf::from(std::path::MAIN_SEPARATOR_STR));

    Box::new(move || locate_repository().unwrap_or_else(|| launch_directory.clone()))
}

fn create_start_session(
    page_token: String,
    registration: Option<Arc<ServeRegistration>>,
    freshness_interval: Option<Duration>,
) -> Result<StartSession, String> {
    let user_dirs = UserDirs::load()?;
    let executable = std::env::current_exe()
        .map_err(|error| format!("the digua executable could not be located: {error}"))?;
    let overrides = ExtractorPaths::read_overrides();

    let fingerprint = AnalyzerFingerprint::new(
        ExtractorPaths::locate(&executable, overrides),
        Arc::new(load_runtime_version),
    );

    Ok(StartSession::new(
        user_dirs,
        fingerprint,
        page_token,
        registration,
        freshness_interval,
    ))
}

fn serve_requests(listener: &TcpListener, respond: &Responder, terminal: &TerminalEndpoint) {
    for connection in listener.incoming() {
        report_failure(
            connection
                .map_err(|error| error.to_string())
                .and_then(|stream| serve_connection(stream, respond, terminal)),
        );
    }
}

fn report_failure(outcome: Result<(), String>) {
    if let Err(message) = outcome {
        eprintln!("digua serve: {message}");
    }
}

fn serve_connection(
    stream: TcpStream,
    respond: &Responder,
    terminal: &TerminalEndpoint,
) -> Result<(), String> {
    stream
        .set_read_timeout(Some(READ_TIMEOUT))
        .map_err(|error| error.to_string())?;

    let mut reader = BufReader::new(&stream);
    let request = read_request(&mut reader);
    let buffered_bytes = reader.buffer().to_vec();

    if let Ok(upgrade) = request.as_ref()
        && TerminalEndpoint::is_terminal_request(upgrade)
    {
        return terminal.open(upgrade, stream, buffered_bytes);
    }

    let should_refresh = request
        .as_ref()
        .is_ok_and(|parsed| parsed.path == "/api/reports/open" || parsed.path == "/api/report");
    let response = request.map_or_else(
        |(status, message)| HttpResponse::new(status, "text/plain; charset=utf-8", message),
        |request| respond(&request),
    );

    if should_refresh && response.status == 200 {
        terminal.refresh_directory();
    }

    let mut writer = &stream;

    writer
        .write_all(&response.to_bytes())
        .map_err(|error| format!("the response could not be sent: {error}"))
}

fn read_request(reader: &mut BufReader<&TcpStream>) -> Result<HttpRequest, (u16, String)> {
    let head = read_head(reader)?;
    let mut request = HttpRequest::parse_head(&head).map_err(|message| (400, message))?;

    if request.content_length > MAX_BODY_BYTES {
        return Err((413, format!("the body is over {MAX_BODY_BYTES} bytes")));
    }

    request.body = vec![0; request.content_length];
    reader
        .read_exact(&mut request.body)
        .map_err(|error| (400, format!("the body could not be read: {error}")))?;

    Ok(request)
}

fn read_head(reader: &mut BufReader<&TcpStream>) -> Result<String, (u16, String)> {
    let mut head = String::new();

    loop {
        let read_bytes = reader
            .read_line(&mut head)
            .map_err(|error| (400, format!("the request could not be read: {error}")))?;

        if read_bytes == 0 || head.ends_with("\r\n\r\n") || head.ends_with("\n\n") {
            return Ok(head);
        }

        if head.len() > MAX_HEAD_BYTES {
            return Err((413, format!("the headers are over {MAX_HEAD_BYTES} bytes")));
        }
    }
}
