use std::io::Write as _;
use std::path::Path;
use std::process::{Command, Stdio};

use digua_core::schema::Snapshot;
use digua_core::ui_language::UiLanguage;

use crate::cancel_signal::CancelSignal;

mod extractor_runtime;

pub use extractor_runtime::ExtractorRuntime;

pub fn run_extractor(
    (runtime, extractor): (ExtractorRuntime, &Path),
    tree_root: &Path,
    revision: &str,
    (language, cancel_signal): (UiLanguage, &CancelSignal),
) -> Result<Snapshot, String> {
    let request = serde_json::json!({
        "protocol_version": 1,
        "repository_root": tree_root,
        "revision": revision,
    });
    let program = runtime.program();
    let mut command = build_extractor_command((runtime, &program), extractor);
    let mut extractor_process = cancel_signal.spawn(&mut command).map_err(|error| {
        describe_start_failure((runtime, &program), extractor, &error, language)
    })?;
    let mut request_input = extractor_process
        .stdin
        .take()
        .ok_or_else(|| "extractor has no stdin".to_owned())?;

    request_input
        .write_all(request.to_string().as_bytes())
        .map_err(|error| format!("request could not be sent to the extractor: {error}"))?;
    drop(request_input);

    let snapshot_output = extractor_process
        .stdout
        .take()
        .ok_or_else(|| "extractor has no stdout".to_owned())?;
    let (status, snapshot_bytes) = cancel_signal
        .wait_output(extractor_process, snapshot_output)
        .map_err(|error| format!("extractor did not finish: {error}"))?;

    if !status.success() {
        return Err(format!("{} failed for {revision}", extractor.display()));
    }

    serde_json::from_slice(&snapshot_bytes)
        .map_err(|error| format!("extractor output is not a snapshot: {error}"))
}

fn build_extractor_command(
    (runtime, program): (ExtractorRuntime, &str),
    extractor: &Path,
) -> Command {
    let mut command = Command::new(program);

    if let Some(root_folder) = find_missing_root(runtime, program) {
        command.env("DOTNET_ROOT", root_folder);
    }

    command
        .arg(extractor)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit());

    command
}

pub fn load_runtime_version(runtime: ExtractorRuntime) -> Option<String> {
    let program = runtime.program();
    let version_reports: Option<Vec<String>> = runtime
        .list_version_arguments()
        .iter()
        .map(|argument| run_version_query((runtime, &program), argument))
        .collect();

    version_reports.map(|reports| reports.join("\n"))
}

fn run_version_query(
    (runtime, program): (ExtractorRuntime, &str),
    argument: &str,
) -> Option<String> {
    let mut command = Command::new(program);

    if let Some(root_folder) = find_missing_root(runtime, program) {
        command.env("DOTNET_ROOT", root_folder);
    }

    let output = command
        .arg(argument)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()?;

    output
        .status
        .success()
        .then(|| String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

pub fn find_missing_root(runtime: ExtractorRuntime, program: &str) -> Option<std::path::PathBuf> {
    if std::env::var_os("DOTNET_ROOT").is_some() {
        return None;
    }

    runtime.find_root(Path::new(program))
}

fn describe_start_failure(
    (runtime, program): (ExtractorRuntime, &str),
    extractor: &Path,
    error: &std::io::Error,
    language: UiLanguage,
) -> String {
    let extractor_path = extractor.display();
    let variable = runtime.variable();

    language.select(
        format!(
            "{program} could not start, so {extractor_path} cannot run: {error}. If {program} is not on PATH, set {variable} to its full path"
        ),
        format!(
            "{program} 啟動不了，所以 {extractor_path} 跑不起來：{error}。如果 {program} 不在 PATH 上，把 {variable} 設成它的完整路徑"
        ),
    )
}

/// 功能：執行和取消分析
/// 規則：讀程式碼要用的工具找不到時，說出是哪個程式、可以設哪個變數
#[cfg(test)]
mod missing_extractors_tests {
    use super::*;

    /// 找不到 `dotnet`，英文訊息提到 `DIGUA_DOTNET`
    #[test]
    fn a_missing_runtime_is_named_with_the_variable_that_points_at_it() {
        let error = std::io::Error::from(std::io::ErrorKind::NotFound);

        let message = describe_start_failure(
            (ExtractorRuntime::Dotnet, "dotnet"),
            Path::new("/x/extractor.dll"),
            &error,
            UiLanguage::English,
        );

        assert!(
            message.starts_with("dotnet could not start, so /x/extractor.dll cannot run"),
            "{message}"
        );
        assert!(
            message.ends_with("set DIGUA_DOTNET to its full path"),
            "{message}"
        );
    }

    /// 找不到 `node`，中文訊息提到 `DIGUA_NODE`
    #[test]
    fn a_missing_runtime_is_explained_in_chinese_when_chinese_is_chosen() {
        let error = std::io::Error::from(std::io::ErrorKind::NotFound);

        let message = describe_start_failure(
            (ExtractorRuntime::Node, "node"),
            Path::new("/x/extractor.cjs"),
            &error,
            UiLanguage::Chinese,
        );

        assert!(
            message.starts_with("node 啟動不了，所以 /x/extractor.cjs 跑不起來"),
            "{message}"
        );
        assert!(
            message.ends_with("把 DIGUA_NODE 設成它的完整路徑"),
            "{message}"
        );
    }
}
