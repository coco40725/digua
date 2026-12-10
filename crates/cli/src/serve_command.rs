use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::time::Duration;

use clap::Args;

use crate::analysis_job::lock_state;
use crate::clock::read_utc_now;
use crate::extractor_paths::ExtractorPaths;
use crate::http_exchange::route_request;
use crate::http_request::HttpRequest;
use crate::http_response::HttpResponse;
use crate::start_session::StartSession;
use crate::terminal_command::TerminalCommand;
use crate::terminal_endpoint::TerminalEndpoint;
use crate::terminal_session::TerminalSession;
use crate::terminal_token::TerminalToken;
use crate::user_dirs::UserDirs;

const LISTEN_HOST: &str = "127.0.0.1";
const MAX_HEAD_BYTES: usize = 16 * 1024;
const MAX_BODY_BYTES: usize = 1024 * 1024;
const READ_TIMEOUT: Duration = Duration::from_secs(5);

type Responder = dyn Fn(&HttpRequest) -> HttpResponse;
type RepositoryLocator = dyn Fn() -> Option<PathBuf> + Send + Sync;

/// `digua serve`: open the viewer locally to read the report and notes, and save the selection back.
#[derive(Args)]
pub struct ServeCommand {
    /// The output folder of `digua analyze`; without it, a start page lets you pick a repo and MR.
    #[arg(long)]
    report: Option<PathBuf>,
    /// Port to listen on; 0 lets the system pick a free one.
    #[arg(long, default_value_t = 5310)]
    port: u16,
    /// Program and arguments for the viewer's terminal; defaults to `claude` on PATH, then $SHELL.
    #[arg(long, env = "DIGUA_TERMINAL_COMMAND")]
    terminal_command: Option<String>,
}

impl ServeCommand {
    pub fn run(&self) -> Result<(String, u8), String> {
        let listener = TcpListener::bind((LISTEN_HOST, self.port))
            .map_err(|error| format!("{LISTEN_HOST}:{} could not be opened: {error}", self.port))?;
        let address = listener
            .local_addr()
            .map_err(|error| format!("the listening address is unknown: {error}"))?;
        let token = TerminalToken::generate()?;

        println!("http://{address}/");
        std::io::stdout()
            .flush()
            .map_err(|error| format!("stdout could not be flushed: {error}"))?;

        let (respond, locate_repository) = self.create_responder(token.as_str())?;
        let session = TerminalSession::new(
            self.resolve_terminal_command(),
            create_directory_locator(locate_repository),
        );
        let terminal = TerminalEndpoint::new(token, address.port(), session);

        serve_requests(&listener, respond.as_ref(), &terminal);

        Ok((String::new(), 0))
    }
}

impl ServeCommand {
    fn create_responder(
        &self,
        page_token: &str,
    ) -> Result<(Box<Responder>, Box<RepositoryLocator>), String> {
        if let Some(report_directory) = self.report.clone() {
            let respond = create_report_responder(report_directory, page_token.to_owned());

            return Ok((respond, Box::new(|| None)));
        }

        let start_session = create_start_session(page_token.to_owned())?;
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

    fn resolve_terminal_command(&self) -> TerminalCommand {
        let search_path = std::env::var_os("PATH");
        let user_shell = std::env::var_os("SHELL");

        TerminalCommand::resolve(
            self.terminal_command.as_deref(),
            search_path.as_deref(),
            user_shell.as_deref(),
        )
    }
}

fn create_report_responder(report_directory: PathBuf, page_token: String) -> Box<Responder> {
    Box::new(move |request| route_request(request, &report_directory, &read_utc_now(), &page_token))
}

fn create_directory_locator(
    locate_repository: Box<RepositoryLocator>,
) -> Box<dyn Fn() -> PathBuf + Send + Sync> {
    let launch_directory = std::env::current_dir()
        .ok()
        .or_else(|| std::env::var_os("HOME").map(PathBuf::from))
        .unwrap_or_else(|| PathBuf::from("/"));

    Box::new(move || locate_repository().unwrap_or_else(|| launch_directory.clone()))
}

fn create_start_session(page_token: String) -> Result<StartSession, String> {
    let user_dirs = UserDirs::load()?;
    let executable = std::env::current_exe()
        .map_err(|error| format!("the digua executable could not be located: {error}"))?;
    let overrides = ExtractorPaths {
        csharp: std::env::var_os("DIGUA_CSHARP_EXTRACTOR").map(PathBuf::from),
        typescript: std::env::var_os("DIGUA_TYPESCRIPT_EXTRACTOR").map(PathBuf::from),
    };

    Ok(StartSession::new(
        user_dirs,
        ExtractorPaths::locate(&executable, overrides),
        page_token,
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

    let response = request.map_or_else(
        |(status, message)| HttpResponse::new(status, "text/plain; charset=utf-8", message),
        |request| respond(&request),
    );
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
