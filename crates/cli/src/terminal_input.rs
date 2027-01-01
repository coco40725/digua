use serde::Deserialize;

/// 畫面透過 WebSocket 送來的一則文字訊息：鍵盤輸入、視窗大小、啟動指定指令或重新啟動。
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case", deny_unknown_fields)]
pub enum TerminalInput {
    Input { data: String },
    Resize { cols: u16, rows: u16 },
    Start { command: String },
    Restart,
}

impl TerminalInput {
    pub fn parse(message_text: &str) -> Result<Self, String> {
        let input: Self = serde_json::from_str(message_text)
            .map_err(|error| format!("the terminal message could not be read: {error}"))?;

        if let Self::Resize { cols: 0, .. } | Self::Resize { rows: 0, .. } = input {
            return Err("the terminal size must be at least 1 × 1".to_owned());
        }

        if let Self::Start { ref command } = input
            && command.trim().is_empty()
        {
            return Err("the terminal command cannot be empty".to_owned());
        }

        Ok(input)
    }
}

/// 不是規則：格式契約
#[cfg(test)]
mod format_tests {
    use super::*;

    #[test]
    fn each_message_type_is_read() {
        assert_eq!(
            TerminalInput::parse(r#"{"type":"input","data":"ls\r"}"#).unwrap(),
            TerminalInput::Input {
                data: "ls\r".to_owned()
            }
        );
        assert_eq!(
            TerminalInput::parse(r#"{"type":"resize","cols":120,"rows":40}"#).unwrap(),
            TerminalInput::Resize {
                cols: 120,
                rows: 40
            }
        );
        assert_eq!(
            TerminalInput::parse(r#"{"type":"start","command":"codex"}"#).unwrap(),
            TerminalInput::Start {
                command: "codex".to_owned()
            }
        );
        assert_eq!(
            TerminalInput::parse(r#"{"type":"restart"}"#).unwrap(),
            TerminalInput::Restart
        );
    }

    #[test]
    fn an_empty_size_or_command_or_unknown_type_is_refused() {
        assert!(TerminalInput::parse(r#"{"type":"resize","cols":0,"rows":40}"#).is_err());
        assert!(TerminalInput::parse(r#"{"type":"resize","cols":80,"rows":0}"#).is_err());
        assert!(TerminalInput::parse(r#"{"type":"start","command":"   "}"#).is_err());
        assert!(TerminalInput::parse(r#"{"type":"kill"}"#).is_err());
    }
}
