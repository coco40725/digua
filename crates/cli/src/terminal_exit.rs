use std::os::unix::process::ExitStatusExt;
use std::process::ExitStatus;

use serde::Serialize;

/// 終端機裡的程式怎麼結束的：結束碼、被哪個訊號停掉，或根本沒啟動成功的原因。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TerminalExit {
    pub code: Option<i32>,
    pub signal: Option<i32>,
    pub failure: Option<String>,
}

impl TerminalExit {
    pub fn new(status: ExitStatus) -> Self {
        Self {
            code: status.code(),
            signal: status.signal(),
            failure: None,
        }
    }

    pub fn create_failure(message: String) -> Self {
        Self {
            code: None,
            signal: None,
            failure: Some(message),
        }
    }
}
