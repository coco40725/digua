use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::time::Duration;

use clap::Args;

use crate::clock::read_utc_now;
use crate::http_exchange::route_request;
use crate::http_request::HttpRequest;
use crate::http_response::HttpResponse;

const LISTEN_HOST: &str = "127.0.0.1";
const MAX_HEAD_BYTES: usize = 16 * 1024;
const MAX_BODY_BYTES: usize = 1024 * 1024;
const READ_TIMEOUT: Duration = Duration::from_secs(5);

/// `digua serve`：在本機開 viewer，讓畫面讀報告和筆記、把目前的選取寫回報告資料夾。
#[derive(Args)]
pub struct ServeCommand {
    /// `digua analyze` 的輸出資料夾。
    #[arg(long)]
    report: PathBuf,
    /// 監聽的 port；0 代表由系統挑一個空的。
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

        for connection in listener.incoming() {
            report_failure(
                connection
                    .map_err(|error| error.to_string())
                    .and_then(|stream| serve_connection(&stream, &self.report)),
            );
        }

        Ok((String::new(), 0))
    }
}

fn report_failure(outcome: Result<(), String>) {
    if let Err(message) = outcome {
        eprintln!("digua serve: {message}");
    }
}

fn serve_connection(stream: &TcpStream, report_directory: &Path) -> Result<(), String> {
    stream
        .set_read_timeout(Some(READ_TIMEOUT))
        .map_err(|error| error.to_string())?;

    let mut reader = BufReader::new(stream);
    let response = read_request(&mut reader).map_or_else(
        |(status, message)| HttpResponse::new(status, "text/plain; charset=utf-8", message),
        |request| route_request(&request, report_directory, &read_utc_now()),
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
