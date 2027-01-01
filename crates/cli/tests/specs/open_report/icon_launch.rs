//! 功能：打開報告
//! 規則：從圖示啟動時，先說關掉視窗就會停止 digua

use std::io::{BufRead, BufReader};
use std::path::Path;
use std::process::{Command, Stdio};

use crate::fixtures::serve::TEST_CACHE_FOLDER;

/// 第一行就是這句話，中文和英文都有
#[test]
fn a_launcher_window_first_says_that_closing_it_stops_digua() {
    let report = tempfile::tempdir().unwrap();
    let chinese = read_first_lines_launched(report.path(), "zh_TW.UTF-8").unwrap();
    let english = read_first_lines_launched(report.path(), "C").unwrap();

    assert_eq!(chinese[0], "digua 正在執行，關掉這個視窗就會停止 digua。");
    assert!(chinese[1].starts_with("http://127.0.0.1:"), "{chinese:?}");
    assert_eq!(
        english[0],
        "digua is running. Closing this window stops digua."
    );
}

fn read_first_lines_launched(report_directory: &Path, locale: &str) -> Result<Vec<String>, String> {
    let mut child = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(["serve", "--port", "0", "--report"])
        .arg(report_directory)
        .env("XDG_CACHE_HOME", report_directory.join(TEST_CACHE_FOLDER))
        .env("DIGUA_LAUNCHER", "1")
        .env("LC_ALL", locale)
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|error| error.to_string())?;
    let mut reader = BufReader::new(child.stdout.take().ok_or("no stdout")?);
    let lines: Result<Vec<String>, String> = (0..2)
        .map(|_| {
            let mut line = String::new();

            reader
                .read_line(&mut line)
                .map_err(|error| error.to_string())?;

            Ok(line.trim_end().to_owned())
        })
        .collect();

    let _ = child.kill();
    let _ = child.wait();

    lines
}
