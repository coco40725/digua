use std::path::Path;

use digua_core::query::ViewContext;
use digua_core::view::ViewData;
use serde_json::{Value, json};

use crate::http_request::HttpRequest;
use crate::http_response::HttpResponse;
use crate::report::render_serve_page;
use crate::report_folder::{
    ensure_view_name, list_view_names, load_report_text, load_view_text, save_context,
};
use crate::report_summary::VIEW_DATA_FILE;
use crate::view_command::describe_feature_view;

pub const HTML: &str = "text/html; charset=utf-8";
pub const JSON: &str = "application/json";
pub const TEXT: &str = "text/plain; charset=utf-8";
pub const LOCAL_HOSTS: [&str; 2] = ["127.0.0.1", "localhost"];
const VIEW_PATH_PREFIX: &str = "/api/views/";

pub fn route_request(
    request: &HttpRequest,
    report_directory: &Path,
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
        ("GET", "/api/notes") => serve_report_file(report_directory, "notes.json", Some("[]")),
        ("POST", "/api/context") => save_posted_context(request, report_directory, now),
        ("GET", "/api/views") => list_views(report_directory),
        ("GET", path) if path.starts_with(VIEW_PATH_PREFIX) => {
            serve_view(report_directory, &path[VIEW_PATH_PREFIX.len()..])
        }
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

fn list_views(report_directory: &Path) -> Result<HttpResponse, String> {
    let view_summaries: Vec<Value> = list_view_names(report_directory)?
        .iter()
        .map(|name| describe_saved_view(report_directory, name))
        .collect();

    Ok(HttpResponse::new(
        200,
        JSON,
        json!(view_summaries).to_string(),
    ))
}

fn describe_saved_view(report_directory: &Path, name: &str) -> Value {
    let view = load_view_text(report_directory, name).and_then(|view_text| {
        serde_json::from_str::<ViewData>(&view_text.unwrap_or_default())
            .map_err(|error| error.to_string())
    });

    match view {
        Ok(feature_view) => describe_feature_view(&feature_view),
        Err(message) => json!({ "name": name, "error": message }),
    }
}

fn serve_view(report_directory: &Path, name: &str) -> Result<HttpResponse, String> {
    if let Err(message) = ensure_view_name(name) {
        return Ok(HttpResponse::new(400, TEXT, message));
    }

    Ok(match load_view_text(report_directory, name)? {
        Some(text) => HttpResponse::new(200, JSON, text),
        None => HttpResponse::new(404, TEXT, format!("no view is named {name}")),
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
    fn notes_default_to_an_empty_list() {
        let report = tempfile::tempdir().unwrap();
        let response = route_request(
            &build_request("GET", "/api/notes"),
            report.path(),
            NOW,
            PAGE_TOKEN,
        );

        assert_eq!(
            (response.status, response.body.as_slice()),
            (200, b"[]".as_slice())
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
        let response = route_request(&request, report.path(), NOW, PAGE_TOKEN);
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
            ..build_request("GET", "/api/notes")
        };
        let local = HttpRequest {
            host: "localhost:5310".to_owned(),
            ..build_request("GET", "/api/notes")
        };

        assert_eq!(
            route_request(&foreign, report.path(), NOW, PAGE_TOKEN).status,
            403
        );
        assert_eq!(
            route_request(&local, report.path(), NOW, PAGE_TOKEN).status,
            200
        );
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
            route_request(&request, report.path(), NOW, PAGE_TOKEN).status,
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
            NOW,
            PAGE_TOKEN,
        );

        assert_eq!(response.body, br#"{"start_page":false}"#);
    }

    #[test]
    fn page_is_the_viewer_waiting_for_the_server() {
        let report = tempfile::tempdir().unwrap();
        let response = route_request(&build_request("GET", "/"), report.path(), NOW, PAGE_TOKEN);
        let page = String::from_utf8(response.body).unwrap();

        assert!(page.contains("__DIGUA_SERVE__"));
        assert!(!page.contains("__DIGUA_DATA__"));
        assert!(
            page.contains(r#"<script id="digua-terminal-token" type="text/plain">feed</script>"#)
        );
    }
}
