use std::path::PathBuf;
use std::sync::mpsc::Receiver;

use serde_json::json;

use crate::terminal_event::TerminalEvent;
use crate::terminal_exit::TerminalExit;

/// 一個畫面接上終端機工作階段時拿到的東西：要重播的輸出、目前狀態、之後的事件。
pub struct TerminalAttachment {
    pub events: Receiver<TerminalEvent>,
    pub replay: Vec<u8>,
    pub command: String,
    pub directory: Option<PathBuf>,
    pub exit: Option<TerminalExit>,
}

impl TerminalAttachment {
    pub fn to_control_text(&self) -> String {
        json!({
            "type": "attached",
            "command": self.command,
            "directory": self.directory,
            "exit": self.exit,
        })
        .to_string()
    }
}
