use std::io::Write as _;
use std::process::{Command, Stdio};

const MAX_PAGES: usize = 20;
const PAGE_SIZE: usize = 100;

pub fn read_env(name: &str) -> Result<String, String> {
    std::env::var(name).map_err(|_| format!("environment variable {name} is not set"))
}

pub fn send_request(
    method: &str,
    url: &str,
    headers: &[String],
    body: Option<&str>,
) -> Result<String, String> {
    let mut header_file = tempfile::NamedTempFile::new()
        .map_err(|error| format!("header file could not be created: {error}"))?;

    header_file
        .write_all(headers.join("\n").as_bytes())
        .map_err(|error| format!("header file could not be written: {error}"))?;

    let header_argument = format!("@{}", header_file.path().display());
    let mut command = Command::new("curl");

    command
        .args([
            "--silent",
            "--show-error",
            "--fail-with-body",
            "--request",
            method,
            "--header",
        ])
        .arg(header_argument)
        .arg(url)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    if body.is_some() {
        command.args(["--data-binary", "@-"]).stdin(Stdio::piped());
    }

    let mut curl_process = command
        .spawn()
        .map_err(|error| format!("curl could not start: {error}"))?;

    send_body(&mut curl_process, body)?;

    let output = curl_process
        .wait_with_output()
        .map_err(|error| format!("curl did not finish: {error}"))?;

    if !output.status.success() {
        let response = String::from_utf8_lossy(&output.stdout);
        let error_output = String::from_utf8_lossy(&output.stderr);

        return Err(format!(
            "{method} {url} failed: {} {}",
            error_output.trim(),
            response.trim()
        ));
    }

    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

pub fn load_comments(
    comments_url: &str,
    headers: &[String],
) -> Result<Vec<(String, String)>, String> {
    let mut comments = Vec::new();

    for page in 1..=MAX_PAGES {
        let page_url = format!("{comments_url}?per_page={PAGE_SIZE}&page={page}");
        let page_comments = load_comment_page(&page_url, headers)?;
        let is_last_page = page_comments.len() < PAGE_SIZE;

        comments.extend(page_comments);

        if is_last_page {
            break;
        }
    }

    Ok(comments)
}

fn send_body(curl_process: &mut std::process::Child, body: Option<&str>) -> Result<(), String> {
    let Some(body_text) = body else {
        return Ok(());
    };
    let mut request_input = curl_process
        .stdin
        .take()
        .ok_or_else(|| "curl has no stdin".to_owned())?;

    request_input
        .write_all(body_text.as_bytes())
        .map_err(|error| format!("request body could not be sent: {error}"))
}

fn load_comment_page(page_url: &str, headers: &[String]) -> Result<Vec<(String, String)>, String> {
    let response = send_request("GET", page_url, headers, None)?;
    let items: Vec<serde_json::Value> = serde_json::from_str(&response)
        .map_err(|error| format!("comment list is not JSON: {error}"))?;

    Ok(items.iter().filter_map(read_comment).collect())
}

fn read_comment(item: &serde_json::Value) -> Option<(String, String)> {
    let id = item.get("id")?.to_string();
    let body = item.get("body")?.as_str()?.to_owned();

    Some((id, body))
}
