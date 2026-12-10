use std::path::PathBuf;

use serde_json::json;

use crate::terminal_exit::TerminalExit;

/// 終端機工作階段發給每個接上的畫面的事：新的輸出、程式重新啟動、程式結束。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TerminalEvent {
    Output(Vec<u8>),
    Started { command: String, directory: PathBuf },
    Exited(TerminalExit),
}

impl TerminalEvent {
    pub fn to_control_text(&self) -> Option<String> {
        let control = match self {
            Self::Output(_) => return None,
            Self::Started { command, directory } => {
                json!({ "type": "started", "command": command, "directory": directory })
            }
            Self::Exited(exit) => json!({
                "type": "exited",
                "code": exit.code,
                "signal": exit.signal,
                "failure": exit.failure,
            }),
        };

        Some(control.to_string())
    }
}
