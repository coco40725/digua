use std::path::Path;

use digua_core::query::{ViewContext, answer_mechanism};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use crate::http_request::HttpRequest;
use crate::http_response::HttpResponse;
use crate::report::render_serve_page;
use crate::report_folder::{FOCUS_FILE, load_report_text, load_view_data, save_context};
use crate::report_summary::VIEW_DATA_FILE;
use crate::source_snippet::SourceSnippet;

#[derive(Deserialize)]
struct MechanismRequest {
    seeds: String,
}

#[derive(Deserialize)]
struct SourceRequest {
    path: String,
    start_line: Option<usize>,
    end_line: Option<usize>,
}

pub const HTML: &str = "text/html; charset=utf-8";
pub const JSON: &str = "application/json";
pub const TEXT: &str = "text/plain; charset=utf-8";
pub const LOCAL_HOSTS: [&str; 2] = ["127.0.0.1", "localhost"];

pub fn route_request(
    request: &HttpRequest,
    report_directory: &Path,
    repository: Option<&Path>,
    now: &str,
    page_token: &str,
) -> HttpResponse {
    if !is_local_host(&request.host) {
        return refuse_foreign_host();
    }

    let outcome = match (request.method.as_str(), request.path.as_str()) {
        ("GET", "/") => {
            render_serve_page(page_token).map(|page| HttpResponse::new(200, HTML, page))
        }
        ("GET", "/api/session") => Ok(HttpResponse::new(200, JSON, r#"{"start_page":false}"#)),
        ("GET", "/api/report") => serve_report_file(report_directory, VIEW_DATA_FILE, None),
        ("POST", "/api/context") => save_posted_context(request, report_directory, now),
        ("POST", "/api/source") => Ok(load_posted_source(request, report_directory, repository)),
        ("GET", "/api/focus") => serve_report_file(report_directory, FOCUS_FILE, Some("null")),
        ("POST", "/api/mechanism") => answer_posted_mechanism(request, report_directory),
        _ => Ok(HttpResponse::new(404, TEXT, "not found")),
    };

    outcome.unwrap_or_else(|message| HttpResponse::new(500, TEXT, message))
}

pub fn refuse_foreign_host() -> HttpResponse {
    HttpResponse::new(
        403,
        TEXT,
        "digua serve only answers 127.0.0.1 and localhost",
    )
}

pub fn is_local_host(host: &str) -> bool {
    let host_name = host.rsplit_once(':').map_or(host, |(name, _)| name);

    LOCAL_HOSTS.contains(&host_name)
}

pub fn parse_json_body<T: DeserializeOwned>(request: &HttpRequest) -> Result<T, HttpResponse> {
    if !request.content_type.starts_with(JSON) {
        return Err(HttpResponse::new(
            415,
            TEXT,
            "send the request as application/json",
        ));
    }

    serde_json::from_slice(&request.body).map_err(|error| {
        HttpResponse::new(400, TEXT, format!("the body could not be read: {error}"))
    })
}

pub fn respond_json(status: u16, body: &Value) -> HttpResponse {
    HttpResponse::new(status, JSON, body.to_string())
}

fn serve_report_file(
    report_directory: &Path,
    file_name: &str,
    fallback: Option<&str>,
) -> Result<HttpResponse, String> {
    let file_text = load_report_text(report_directory, file_name)?;

    Ok(match (file_text, fallback) {
        (Some(text), _) => HttpResponse::new(200, JSON, text),
        (None, Some(empty)) => HttpResponse::new(200, JSON, empty),
        (None, None) => HttpResponse::new(404, TEXT, format!("{file_name} is not in the report")),
    })
}

fn save_posted_context(
    request: &HttpRequest,
    report_directory: &Path,
    now: &str,
) -> Result<HttpResponse, String> {
    if !request.content_type.starts_with(JSON) {
        return Ok(HttpResponse::new(
            415,
            TEXT,
            "send the view context as application/json",
        ));
    }

    let Some(context) = parse_context_update(&request.body, now) else {
        return Ok(HttpResponse::new(
            400,
            TEXT,
            "the body is not a view context",
        ));
    };

    save_context(report_directory, &context)?;

    Ok(HttpResponse::new(204, TEXT, ""))
}

fn load_posted_source(
    request: &HttpRequest,
    report_directory: &Path,
    repository: Option<&Path>,
) -> HttpResponse {
    let source_request: SourceRequest = match parse_json_body(request) {
        Ok(parsed) => parsed,
        Err(response) => return response,
    };
    let range = source_request
        .start_line
        .zip(source_request.end_line)
        .or_else(|| source_request.start_line.map(|line| (line, line)));

    match SourceSnippet::load(report_directory, repository, &source_request.path, range) {
        Ok(snippet) => respond_json(200, &json!(snippet)),
        Err((status, message)) => HttpResponse::new(status, TEXT, message),
    }
}

fn answer_posted_mechanism(
    request: &HttpRequest,
    report_directory: &Path,
) -> Result<HttpResponse, String> {
    let mechanism_request: MechanismRequest = match parse_json_body(request) {
        Ok(parsed) => parsed,
        Err(response) => return Ok(response),
    };
    let view_data = load_view_data(report_directory)?;

    Ok(
        match answer_mechanism(&view_data, &mechanism_request.seeds) {
            Ok(mechanism) => respond_json(200, &json!(mechanism)),
            Err(message) => HttpResponse::new(400, TEXT, message),
        },
    )
}

fn parse_context_update(body: &[u8], now: &str) -> Option<ViewContext> {
    let mut fields: serde_json::Map<String, Value> = serde_json::from_slice(body).ok()?;

    fields.insert("updated_at".to_owned(), Value::String(now.to_owned()));

    serde_json::from_value(Value::Object(fields)).ok()
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    const NOW: &str = "2026-12-08T10:00:00Z";
    const PAGE_TOKEN: &str = "feed";

    fn build_request(method: &str, path: &str) -> HttpRequest {
        HttpRequest {
            method: method.to_owned(),
            path: path.to_owned(),
            host: "127.0.0.1:5310".to_owned(),
            ..HttpRequest::default()
        }
    }

    #[test]
    fn focus_defaults_to_null() {
        let report = tempfile::tempdir().unwrap();
        let response = route_request(
            &build_request("GET", "/api/focus"),
            report.path(),
            None,
            NOW,
            PAGE_TOKEN,
        );

        assert_eq!(
            (response.status, response.body.as_slice()),
            (200, b"null".as_slice())
        );
    }

    #[test]
    fn posted_context_is_saved_with_the_server_time() {
        let report = tempfile::tempdir().unwrap();
        let request = HttpRequest {
            content_type: JSON.to_owned(),
            body: br#"{"mode":"review","unit":null,"selected":["cs:A"]}"#.to_vec(),
            ..build_request("POST", "/api/context")
        };
        let response = route_request(&request, report.path(), None, NOW, PAGE_TOKEN);
        let saved = std::fs::read_to_string(report.path().join("context.json")).unwrap();
        let context: ViewContext = serde_json::from_str(&saved).unwrap();

        assert_eq!(response.status, 204);
        assert_eq!(context.selected, ["cs:A"]);
        assert_eq!(context.updated_at, NOW);
    }

    #[test]
    fn other_hosts_are_refused_but_localhost_is_served() {
        let report = tempfile::tempdir().unwrap();
        let foreign = HttpRequest {
            host: "attacker.example:5310".to_owned(),
            ..build_request("GET", "/api/focus")
        };
        let local = HttpRequest {
            host: "localhost:5310".to_owned(),
            ..build_request("GET", "/api/focus")
        };

        assert_eq!(
            route_request(&foreign, report.path(), None, NOW, PAGE_TOKEN).status,
            403
        );
        assert_eq!(
            route_request(&local, report.path(), None, NOW, PAGE_TOKEN).status,
            200
        );
    }

    #[test]
    fn posted_context_keeps_the_agent_focus_the_viewer_shows() {
        let report = tempfile::tempdir().unwrap();
        let post_context = |body: &[u8]| {
            let request = HttpRequest {
                content_type: JSON.to_owned(),
                body: body.to_vec(),
                ..build_request("POST", "/api/context")
            };

            route_request(&request, report.path(), None, NOW, PAGE_TOKEN);

            std::fs::read_to_string(report.path().join("context.json")).unwrap()
        };
        let focused = post_context(
            br#"{"mode":"architecture","unit":null,"selected":[],"focus":"order-audit"}"#,
        );
        let left =
            post_context(br#"{"mode":"architecture","unit":null,"selected":[],"focus":null}"#);
        let focused_context: ViewContext = serde_json::from_str(&focused).unwrap();

        assert_eq!(focused_context.focus.as_deref(), Some("order-audit"));
        assert!(!left.contains("focus"), "{left}");
    }

    #[test]
    fn context_must_be_sent_as_json() {
        let report = tempfile::tempdir().unwrap();
        let request = HttpRequest {
            content_type: "text/plain".to_owned(),
            body: br#"{"mode":"review","unit":null,"selected":[]}"#.to_vec(),
            ..build_request("POST", "/api/context")
        };

        assert_eq!(
            route_request(&request, report.path(), None, NOW, PAGE_TOKEN).status,
            415
        );
        assert!(!report.path().join("context.json").exists());
    }

    #[test]
    fn a_server_started_with_a_report_has_no_start_page() {
        let report = tempfile::tempdir().unwrap();
        let response = route_request(
            &build_request("GET", "/api/session"),
            report.path(),
            None,
            NOW,
            PAGE_TOKEN,
        );

        assert_eq!(response.body, br#"{"start_page":false}"#);
    }

    #[test]
    fn page_is_the_viewer_waiting_for_the_server() {
        let report = tempfile::tempdir().unwrap();
        let response = route_request(
            &build_request("GET", "/"),
            report.path(),
            None,
            NOW,
            PAGE_TOKEN,
        );
        let page = String::from_utf8(response.body).unwrap();

        assert!(page.contains("__DIGUA_SERVE__"));
        assert!(!page.contains("__DIGUA_DATA__"));
        assert!(
            page.contains(r#"<script id="digua-terminal-token" type="text/plain">feed</script>"#)
        );
    }
}
