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
    let mut extractor_process = Command::new(runtime.program())
        .arg(extractor)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()
        .map_err(|error| format!("{} could not start: {error}", extractor.display()))?;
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
