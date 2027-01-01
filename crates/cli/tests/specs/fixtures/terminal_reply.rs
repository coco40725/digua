use serde_json::Value;

pub struct TerminalReply {
    pub controls: Vec<Value>,
    pub output: String,
}
