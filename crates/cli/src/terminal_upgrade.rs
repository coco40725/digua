use tungstenite::handshake::derive_accept_key;

use crate::http_exchange::{LOCAL_HOSTS, TEXT, is_local_host, refuse_foreign_host};
use crate::http_request::HttpRequest;
use crate::http_response::HttpResponse;
use crate::terminal_token::TerminalToken;
#[cfg(test)]
use crate::web_socket_headers::WebSocketHeaders;

pub const TERMINAL_PATH: &str = "/api/terminal";
const TOKEN_PARAMETER: &str = "token";
const WEBSOCKET_VERSION: &str = "13";

/// 檢查升級成終端機 WebSocket 的請求：本機 Host、serve 自己的 Origin、token、合格的握手，回傳 accept 金鑰。
pub fn ensure_terminal_upgrade(
    request: &HttpRequest,
    token: &TerminalToken,
    port: u16,
) -> Result<String, HttpResponse> {
    if !is_local_host(&request.host) {
        return Err(refuse_foreign_host());
    }

    if !is_serve_origin(request.websocket.origin.as_deref(), port) {
        return Err(refuse(
            "the terminal only accepts the page digua serve served",
        ));
    }

    let offered_token = request
        .find_query_value(TOKEN_PARAMETER)
        .unwrap_or_default();

    if !token.is_equal(offered_token) {
        return Err(refuse("the terminal token is missing or wrong"));
    }

    ensure_websocket_handshake(request)?;

    Ok(derive_accept_key(request.websocket.key.as_bytes()))
}

pub fn render_switching_protocols(accept_key: &str) -> String {
    format!(
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept_key}\r\n\r\n"
    )
}

fn is_serve_origin(origin: Option<&str>, port: u16) -> bool {
    origin.is_some_and(|origin_text| {
        LOCAL_HOSTS
            .iter()
            .any(|host| origin_text == format!("http://{host}:{port}"))
    })
}

fn ensure_websocket_handshake(request: &HttpRequest) -> Result<(), HttpResponse> {
    if request.method != "GET" || !request.websocket.is_websocket_upgrade() {
        return Err(HttpResponse::new(
            400,
            TEXT,
            "the terminal only speaks WebSocket",
        ));
    }

    if request.websocket.version != WEBSOCKET_VERSION || request.websocket.key.is_empty() {
        return Err(HttpResponse::new(
            426,
            TEXT,
            "the terminal needs WebSocket version 13 with a key",
        ));
    }

    Ok(())
}

fn refuse(message: &str) -> HttpResponse {
    HttpResponse::new(403, TEXT, message)
}

#[cfg(test)]
const PORT: u16 = 5310;

#[cfg(test)]
const KEY: &str = "dGhlIHNhbXBsZSBub25jZQ==";

#[cfg(test)]
fn create_token() -> TerminalToken {
    TerminalToken::new(&[0x12, 0x34])
}

#[cfg(test)]
fn build_upgrade() -> HttpRequest {
    HttpRequest {
        method: "GET".to_owned(),
        path: TERMINAL_PATH.to_owned(),
        query: "token=1234".to_owned(),
        host: "127.0.0.1:5310".to_owned(),
        websocket: WebSocketHeaders {
            origin: Some("http://127.0.0.1:5310".to_owned()),
            upgrade: "websocket".to_owned(),
            connection: "keep-alive, Upgrade".to_owned(),
            key: KEY.to_owned(),
            version: "13".to_owned(),
        },
        ..HttpRequest::default()
    }
}

#[cfg(test)]
fn find_status(request: &HttpRequest) -> Result<String, u16> {
    ensure_terminal_upgrade(request, &create_token(), PORT).map_err(|response| response.status)
}

/// 功能：本機伺服器的存取限制
/// 規則：只有 digua 自己的頁面帶對的 token，才能開終端機
#[cfg(test)]
mod page_token_tests {
    use super::*;

    /// digua 自己的頁面帶對 token，可以連上
    #[test]
    fn the_served_page_is_accepted_with_the_rfc_accept_key() {
        let localhost = HttpRequest {
            host: "localhost:5310".to_owned(),
            ..replace_origin(Some("http://localhost:5310"))
        };

        assert_eq!(
            find_status(&build_upgrade()),
            Ok("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=".to_owned())
        );
        assert!(find_status(&localhost).is_ok());
    }

    /// 沒說從哪個網站來，或來自別的網站，都拒絕
    #[test]
    fn a_missing_or_foreign_origin_is_refused() {
        assert_eq!(find_status(&replace_origin(None)), Err(403));
        assert_eq!(
            find_status(&replace_origin(Some("http://attacker.example"))),
            Err(403)
        );
        assert_eq!(
            find_status(&replace_origin(Some("http://127.0.0.1:5311"))),
            Err(403)
        );
        assert_eq!(
            find_status(&replace_origin(Some("https://127.0.0.1:5310"))),
            Err(403)
        );
        assert_eq!(find_status(&replace_origin(Some("null"))), Err(403));
    }

    /// 沒帶 token 或帶錯都拒絕
    #[test]
    fn a_missing_or_wrong_token_is_refused() {
        let missing = HttpRequest {
            query: String::new(),
            ..build_upgrade()
        };
        let wrong = HttpRequest {
            query: "token=1235".to_owned(),
            ..build_upgrade()
        };
        let renamed = HttpRequest {
            query: "tokens=1234".to_owned(),
            ..build_upgrade()
        };

        assert_eq!(find_status(&missing), Err(403));
        assert_eq!(find_status(&wrong), Err(403));
        assert_eq!(find_status(&renamed), Err(403));
    }

    fn replace_origin(origin: Option<&str>) -> HttpRequest {
        let mut request = build_upgrade();

        request.websocket.origin = origin.map(str::to_owned);

        request
    }
}

/// 功能：本機伺服器的存取限制
/// 規則：伺服器只回應連到 `127.0.0.1` 和 `localhost` 的請求
#[cfg(test)]
mod local_hosts_tests {
    use super::*;

    /// 用外部的主機名稱連終端機，回 403
    #[test]
    fn a_foreign_host_is_refused() {
        let request = HttpRequest {
            host: "attacker.example:5310".to_owned(),
            ..build_upgrade()
        };

        assert_eq!(find_status(&request), Err(403));
    }
}

/// 不是規則：格式契約
#[cfg(test)]
mod format_tests {
    use super::*;

    #[test]
    fn a_plain_request_or_an_old_websocket_is_not_upgraded() {
        let mut plain = build_upgrade();
        let mut old_version = build_upgrade();

        plain.websocket.upgrade = String::new();
        old_version.websocket.version = "8".to_owned();

        assert_eq!(find_status(&plain), Err(400));
        assert_eq!(find_status(&old_version), Err(426));
    }
}
