use std::path::PathBuf;
use std::sync::mpsc::Receiver;

use serde_json::json;

use crate::terminal_event::TerminalEvent;
use crate::terminal_exit::TerminalExit;
use crate::terminal_preset::TerminalPreset;

/// 一個畫面接上終端機工作階段時拿到的東西：要重播的輸出、目前狀態、可選預設指令與之後的事件。
pub struct TerminalAttachment {
    pub events: Receiver<TerminalEvent>,
    pub replay: Vec<u8>,
    pub command: String,
    pub directory: Option<PathBuf>,
    pub exit: Option<TerminalExit>,
    pub presets: Vec<TerminalPreset>,
}

impl TerminalAttachment {
    pub fn to_control_text(&self) -> String {
        json!({
            "type": "attached",
            "command": self.command,
            "directory": self.directory,
            "exit": self.exit,
            "presets": self.presets,
        })
        .to_string()
    }
}
