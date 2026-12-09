use std::io::Write as _;
use std::path::Path;
use std::process::{Command, Stdio};

use digua_core::schema::Snapshot;

mod extractor_runtime;

pub use extractor_runtime::ExtractorRuntime;

pub fn run_extractor(
    runtime: ExtractorRuntime,
    extractor: &Path,
    tree_root: &Path,
    revision: &str,
) -> Result<Snapshot, String> {
    let request = serde_json::json!({
        "protocol_version": 1,
        "repository_root": tree_root,
        "revision": revision,
    });
    let program = runtime.program();
    let mut command = Command::new(&program);

    if let Some(root_folder) = find_missing_root(runtime, &program) {
        command.env("DOTNET_ROOT", root_folder);
    }

    let mut extractor_process = command
        .arg(extractor)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()
        .map_err(|error| describe_start_failure(runtime, &program, extractor, &error))?;
    let mut request_input = extractor_process
        .stdin
        .take()
        .ok_or_else(|| "extractor has no stdin".to_owned())?;

    request_input
        .write_all(request.to_string().as_bytes())
        .map_err(|error| format!("request could not be sent to the extractor: {error}"))?;
    drop(request_input);

    let output = extractor_process
        .wait_with_output()
        .map_err(|error| format!("extractor did not finish: {error}"))?;

    if !output.status.success() {
        return Err(format!("{} failed for {revision}", extractor.display()));
    }

    serde_json::from_slice(&output.stdout)
        .map_err(|error| format!("extractor output is not a snapshot: {error}"))
}

fn find_missing_root(runtime: ExtractorRuntime, program: &str) -> Option<std::path::PathBuf> {
    if std::env::var_os("DOTNET_ROOT").is_some() {
        return None;
    }

    runtime.find_root(Path::new(program))
}

fn describe_start_failure(
    runtime: ExtractorRuntime,
    program: &str,
    extractor: &Path,
    error: &std::io::Error,
) -> String {
    format!(
        "{program} could not start, so {} cannot run: {error}. If {program} is not on PATH, set {} to its full path",
        extractor.display(),
        runtime.variable()
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_runtime_is_named_with_the_variable_that_points_at_it() {
        let error = std::io::Error::from(std::io::ErrorKind::NotFound);

        let message = describe_start_failure(
            ExtractorRuntime::Dotnet,
            "dotnet",
            Path::new("/x/extractor.dll"),
            &error,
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
}
