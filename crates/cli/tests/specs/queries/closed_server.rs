//! 功能：用指令查報告
//! 規則：digua serve 關掉後，指令就不再讀它的報告

use std::path::Path;
use std::process::Command;

use crate::fixtures::serve::{TEST_CACHE_FOLDER, start_server};

/// 開著時指令讀得到報告，關掉後就讀不到
#[test]
fn without_report_commands_read_the_report_open_in_the_running_serve_until_it_stops() {
    let report = tempfile::tempdir().unwrap();
    let mut server = start_server(report.path()).unwrap();
    let while_serving = run_context_outside_the_panel(report.path()).unwrap();
    let context: serde_json::Value = serde_json::from_slice(&while_serving.stdout).unwrap();

    assert_eq!(context["report"], report.path().display().to_string());

    server.child.kill().unwrap();
    server.child.wait().unwrap();

    let after_stopping = run_context_outside_the_panel(report.path()).unwrap();
    let message = String::from_utf8_lossy(&after_stopping.stderr);

    assert_eq!(after_stopping.status.code(), Some(1));
    assert!(message.contains("--report"), "{message}");
}

fn run_context_outside_the_panel(report_directory: &Path) -> Result<std::process::Output, String> {
    Command::new(env!("CARGO_BIN_EXE_digua"))
        .arg("context")
        .env("XDG_CACHE_HOME", report_directory.join(TEST_CACHE_FOLDER))
        .env_remove("DIGUA_SERVE_STATE")
        .output()
        .map_err(|error| error.to_string())
}
