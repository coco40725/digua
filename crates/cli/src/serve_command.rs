use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::time::Duration;

use clap::Args;

use crate::clock::read_utc_now;
use crate::extractor_paths::ExtractorPaths;
use crate::http_exchange::route_request;
use crate::http_request::HttpRequest;
use crate::http_response::HttpResponse;
use crate::start_session::StartSession;
use crate::user_dirs::UserDirs;

const LISTEN_HOST: &str = "127.0.0.1";
const MAX_HEAD_BYTES: usize = 16 * 1024;
const MAX_BODY_BYTES: usize = 1024 * 1024;
const READ_TIMEOUT: Duration = Duration::from_secs(5);

type Responder = dyn Fn(&HttpRequest) -> HttpResponse;

/// `digua serve`: open the viewer locally to read the report and notes, and save the selection back.
#[derive(Args)]
pub struct ServeCommand {
    /// The output folder of `digua analyze`; without it, a start page lets you pick a repo and MR.
    #[arg(long)]
    report: Option<PathBuf>,
    /// Port to listen on; 0 lets the system pick a free one.
    #[arg(long, default_value_t = 5310)]
    port: u16,
}

impl ServeCommand {
    pub fn run(&self) -> Result<(String, u8), String> {
        let listener = TcpListener::bind((LISTEN_HOST, self.port))
            .map_err(|error| format!("{LISTEN_HOST}:{} could not be opened: {error}", self.port))?;
        let address = listener
            .local_addr()
            .map_err(|error| format!("the listening address is unknown: {error}"))?;

        println!("http://{address}/");
        std::io::stdout()
            .flush()
            .map_err(|error| format!("stdout could not be flushed: {error}"))?;

        let respond = self.create_responder()?;

        serve_requests(&listener, respond.as_ref());

        Ok((String::new(), 0))
    }
}

impl ServeCommand {
    fn create_responder(&self) -> Result<Box<Responder>, String> {
        if let Some(report_directory) = self.report.clone() {
            return Ok(create_report_responder(report_directory));
        }

        create_start_session().map(create_start_responder)
    }
}

fn create_report_responder(report_directory: PathBuf) -> Box<Responder> {
    Box::new(move |request| route_request(request, &report_directory, &read_utc_now()))
}

fn create_start_responder(start_session: StartSession) -> Box<Responder> {
    Box::new(move |request| start_session.route(request, &read_utc_now()))
}

fn create_start_session() -> Result<StartSession, String> {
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
    ))
}

fn serve_requests(listener: &TcpListener, respond: &Responder) {
    for connection in listener.incoming() {
        report_failure(
            connection
                .map_err(|error| error.to_string())
                .and_then(|stream| serve_connection(&stream, respond)),
        );
    }
}

fn report_failure(outcome: Result<(), String>) {
    if let Err(message) = outcome {
        eprintln!("digua serve: {message}");
    }
}

fn serve_connection(stream: &TcpStream, respond: &Responder) -> Result<(), String> {
    stream
        .set_read_timeout(Some(READ_TIMEOUT))
        .map_err(|error| error.to_string())?;

    let mut reader = BufReader::new(stream);
    let response = read_request(&mut reader).map_or_else(
        |(status, message)| HttpResponse::new(status, "text/plain; charset=utf-8", message),
        |request| respond(&request),
    );

    let mut writer = stream;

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
