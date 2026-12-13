use std::io::Write;
use std::net::TcpStream;
use std::sync::Arc;
use std::time::Duration;

use tungstenite::WebSocket;
use tungstenite::protocol::{Role, WebSocketConfig};

use crate::http_request::HttpRequest;
use crate::terminal_connection::serve_terminal_connection;
use crate::terminal_session::TerminalSession;
use crate::terminal_token::TerminalToken;
use crate::terminal_upgrade::{TERMINAL_PATH, ensure_terminal_upgrade, render_switching_protocols};

const POLL_INTERVAL: Duration = Duration::from_millis(10);
const WRITE_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_MESSAGE_BYTES: usize = 1024 * 1024;

/// `digua serve` 上的終端機入口：檢查升級請求，通過的連線交給自己的執行緒接上工作階段。
pub struct TerminalEndpoint {
    token: TerminalToken,
    port: u16,
    session: Arc<TerminalSession>,
}

impl TerminalEndpoint {
    pub fn new(token: TerminalToken, port: u16, session: TerminalSession) -> Self {
        Self {
            token,
            port,
            session: Arc::new(session),
        }
    }

    pub fn is_terminal_request(request: &HttpRequest) -> bool {
        request.path == TERMINAL_PATH
    }

    pub fn refresh_directory(&self) {
        self.session.refresh_directory();
    }

    pub fn open(
        &self,
        request: &HttpRequest,
        stream: TcpStream,
        buffered_bytes: Vec<u8>,
    ) -> Result<(), String> {
        let mut writer = &stream;
        let head = match ensure_terminal_upgrade(request, &self.token, self.port) {
            Ok(accept_key) => render_switching_protocols(&accept_key).into_bytes(),
            Err(refusal) => {
                return writer
                    .write_all(&refusal.to_bytes())
                    .map_err(|error| format!("the refusal could not be sent: {error}"));
            }
        };

        writer
            .write_all(&head)
            .map_err(|error| format!("the terminal handshake could not be sent: {error}"))?;

        self.spawn_connection(stream, buffered_bytes)
    }

    fn spawn_connection(&self, stream: TcpStream, buffered_bytes: Vec<u8>) -> Result<(), String> {
        stream
            .set_read_timeout(Some(POLL_INTERVAL))
            .and_then(|()| stream.set_write_timeout(Some(WRITE_TIMEOUT)))
            .map_err(|error| format!("the terminal connection could not be set up: {error}"))?;

        let config = WebSocketConfig::default().max_message_size(Some(MAX_MESSAGE_BYTES));
        let websocket =
            WebSocket::from_partially_read(stream, buffered_bytes, Role::Server, Some(config));
        let session = Arc::clone(&self.session);

        std::thread::Builder::new()
            .name("digua-terminal-connection".to_owned())
            .spawn(move || run_connection(websocket, &session))
            .map(|_| ())
            .map_err(|error| format!("the terminal connection could not start: {error}"))
    }
}

fn run_connection(websocket: WebSocket<TcpStream>, session: &TerminalSession) {
    if let Err(message) = serve_terminal_connection(websocket, session) {
        eprintln!("digua serve: {message}");
    }
}
