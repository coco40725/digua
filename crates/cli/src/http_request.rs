use digua_core::ui_language::UiLanguage;

use crate::web_socket_headers::WebSocketHeaders;

/// 從 socket 讀到的一個 HTTP 請求：方法、路徑與查詢字串、Host、Content-Type、內容、WebSocket 標頭。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct HttpRequest {
    pub method: String,
    pub path: String,
    pub query: String,
    pub host: String,
    pub content_type: String,
    pub content_length: usize,
    pub body: Vec<u8>,
    pub language: UiLanguage,
    pub websocket: WebSocketHeaders,
}

impl HttpRequest {
    pub fn parse_head(head: &str) -> Result<Self, String> {
        let mut lines = head.lines();
        let request_line = lines.next().ok_or("empty request")?;
        let mut parts = request_line.split_whitespace();
        let method = parts.next().ok_or("request line has no method")?.to_owned();
        let target = parts.next().ok_or("request line has no path")?;
        let (path, query) = target.split_once('?').unwrap_or((target, ""));
        let mut request = Self {
            method,
            path: path.to_owned(),
            query: query.to_owned(),
            ..Self::default()
        };

        let mut language_headers = LanguageHeaders::default();

        for (name, header_value) in lines.filter_map(|line| line.split_once(':')) {
            let header_name = name.to_ascii_lowercase();

            language_headers.apply_header(&header_name, header_value.trim());
            request
                .websocket
                .apply_header(&header_name, header_value.trim());
            request.apply_header(&header_name, header_value.trim())?;
        }

        request.language = language_headers.into_language();

        Ok(request)
    }

    pub fn find_query_value(&self, name: &str) -> Option<&str> {
        self.query
            .split('&')
            .filter_map(|pair| pair.split_once('='))
            .find(|(key, _)| *key == name)
            .map(|(_, query_value)| query_value)
    }

    fn apply_header(&mut self, name: &str, header_value: &str) -> Result<(), String> {
        match name {
            "host" => header_value.clone_into(&mut self.host),
            "content-type" => header_value.clone_into(&mut self.content_type),
            "content-length" => {
                self.content_length = header_value
                    .parse()
                    .map_err(|error| format!("bad Content-Length {header_value}: {error}"))?;
            }
            _ => {}
        }

        Ok(())
    }
}

#[derive(Default)]
struct LanguageHeaders {
    cookie: Option<String>,
    accept_language: Option<String>,
}

impl LanguageHeaders {
    fn apply_header(&mut self, name: &str, header_value: &str) {
        match name {
            "cookie" => self.cookie = Some(header_value.to_owned()),
            "accept-language" => self.accept_language = Some(header_value.to_owned()),
            _ => {}
        }
    }

    fn into_language(self) -> UiLanguage {
        UiLanguage::parse_headers(self.cookie.as_deref(), self.accept_language.as_deref())
    }
}
