/// 升級成 WebSocket 時要看的標頭：Origin、Upgrade、Connection、金鑰與版本。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct WebSocketHeaders {
    pub origin: Option<String>,
    pub upgrade: String,
    pub connection: String,
    pub key: String,
    pub version: String,
}

impl WebSocketHeaders {
    pub fn apply_header(&mut self, name: &str, header_value: &str) {
        let field = match name {
            "origin" => {
                self.origin = Some(header_value.to_owned());

                return;
            }
            "upgrade" => &mut self.upgrade,
            "connection" => &mut self.connection,
            "sec-websocket-key" => &mut self.key,
            "sec-websocket-version" => &mut self.version,
            _ => return,
        };

        header_value.clone_into(field);
    }

    pub fn is_websocket_upgrade(&self) -> bool {
        let asks_upgrade = self
            .connection
            .split(',')
            .any(|token| token.trim().eq_ignore_ascii_case("upgrade"));

        asks_upgrade && self.upgrade.eq_ignore_ascii_case("websocket")
    }
}
