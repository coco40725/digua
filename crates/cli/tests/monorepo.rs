#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::process::Command;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use flate2::read::GzDecoder;

const BACKEND_SERVICE: &str = "backend/Shop.Api/Orders/OrderService.cs";
const SOURCE_URL_TEMPLATE: &str =
    "https://gitlab.example.com/shop/-/blob/{revision}/{path}#L{line}";

fn export_fixture(source: &Path, destination: &Path) -> io::Result<()> {
    std::fs::create_dir_all(destination)?;

    for entry in std::fs::read_dir(source)? {
        let entry = entry?;
        let target = destination.join(entry.file_name());

        if entry.file_type()?.is_dir() {
            export_fixture(&entry.path(), &target)?;
        } else {
            std::fs::copy(entry.path(), target)?;
        }
    }

    Ok(())
}

fn run_git(repository: &Path, arguments: &[&str]) -> io::Result<()> {
    let status = Command::new("git")
        .arg("-C")
        .arg(repository)
        .args([
            "-c",
            "user.name=digua",
            "-c",
            "user.email=digua@example.com",
        ])
        .args(arguments)
        .status()?;

    if status.success() {
        return Ok(());
    }

    Err(io::Error::other(format!("git {arguments:?} failed")))
}

fn create_changed_repository(root: &Path) -> io::Result<PathBuf> {
    let repository = root.join("repo");
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/monorepo");

    export_fixture(&fixture, &repository)?;
    run_git(&repository, &["init", "--quiet"])?;
    run_git(&repository, &["add", "."])?;
    run_git(&repository, &["commit", "--quiet", "-m", "base"])?;

    let service_path = repository.join(BACKEND_SERVICE);
    let changed_service = std::fs::read_to_string(&service_path)?
        .replace(
            "return orders;",
            "return orders.Where(order => order.Total > 0).ToList();",
        )
        .replace("new Order(id, total)", "new Order(id, Math.Max(total, 0))");

    std::fs::write(&service_path, changed_service)?;
    run_git(&repository, &["commit", "--quiet", "-am", "head"])?;

    Ok(repository)
}

fn read_extractor_path(variable: &str) -> Result<String, String> {
    std::env::var(variable)
        .map_err(|_| format!("set {variable} to the built extractor before running this test"))
}

fn analyze_changed_repository(root: &Path) -> Result<PathBuf, String> {
    let repository = create_changed_repository(root).map_err(|error| error.to_string())?;
    let report_directory = root.join("report");
    let csharp_extractor = read_extractor_path("DIGUA_E2E_CSHARP_EXTRACTOR")?;
    let typescript_extractor = read_extractor_path("DIGUA_E2E_TYPESCRIPT_EXTRACTOR")?;
    let status = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(["analyze", "--base", "HEAD~1", "--head", "HEAD"])
        .arg("--repo")
        .arg(&repository)
        .args(["--csharp-extractor", &csharp_extractor])
        .args(["--typescript-extractor", &typescript_extractor])
        .args(["--source-url", SOURCE_URL_TEMPLATE])
        .arg("--out")
        .arg(&report_directory)
        .env("LC_ALL", "zh_TW.UTF-8")
        .status()
        .map_err(|error| error.to_string())?;

    if !status.success() {
        return Err("digua analyze failed".to_owned());
    }

    Ok(report_directory)
}

#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn backend_change_reaches_the_frontend_pages_in_the_same_repository() {
    let workspace = tempfile::tempdir().unwrap();
    let report_directory = analyze_changed_repository(workspace.path()).unwrap();
    let summary = std::fs::read_to_string(report_directory.join("summary.md")).unwrap();

    assert!(summary.contains("- 頁面（1）：`/orders`\n"), "{summary}");
    assert!(
        summary.contains("- GraphQL（1）：`Query.orders`"),
        "{summary}"
    );
    assert!(
        summary.contains("- 頁面（1）：`/orders/:id/edit`"),
        "{summary}"
    );
    assert!(
        summary.contains("- HTTP（1）：`PUT /orders/{id}`"),
        "{summary}"
    );
    assert!(
        summary.contains("前端送出的請求 2 個，0 個對不上後端入口。"),
        "{summary}"
    );

    let report_html = std::fs::read_to_string(report_directory.join("report.html")).unwrap();
    let view_json = std::fs::read_to_string(report_directory.join("view-data.json")).unwrap();
    let embedded_json = decode_embedded_data(&report_html).unwrap();

    assert!(!report_html.contains("__DIGUA_DATA__"));
    assert_eq!(embedded_json, view_json);
    assert!(
        embedded_json.contains(r#""route":"/orders""#),
        "{embedded_json}"
    );
}

fn decode_embedded_data(report_html: &str) -> Result<String, String> {
    let encoded_data = report_html
        .split(r#"<script id="digua-data" type="application/octet-stream" data-encoding="gzip+base64">"#)
        .nth(1)
        .and_then(|rest| rest.split("</script>").next())
        .ok_or("report.html has no gzip+base64 data element")?;
    let compressed_json = STANDARD
        .decode(encoded_data)
        .map_err(|error| error.to_string())?;
    let mut embedded_json = String::new();

    GzDecoder::new(compressed_json.as_slice())
        .read_to_string(&mut embedded_json)
        .map_err(|error| error.to_string())?;

    Ok(embedded_json)
}

#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn report_carries_diffs_source_url_and_system_map_for_the_viewer() {
    let workspace = tempfile::tempdir().unwrap();
    let report_directory = analyze_changed_repository(workspace.path()).unwrap();

    assert_eq!(
        list_missing_extensions(&report_directory).unwrap(),
        Vec::<String>::new()
    );
}

#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn backend_change_touches_the_api_path_of_every_page_calling_it() {
    let workspace = tempfile::tempdir().unwrap();
    let report_directory = analyze_changed_repository(workspace.path()).unwrap();
    let touched_routes = list_touched_routes(&report_directory).unwrap();

    assert!(
        touched_routes.contains(&("/orders".to_owned(), "Query.orders".to_owned())),
        "{touched_routes:?}"
    );
    assert!(
        touched_routes.contains(&("/orders/:id/edit".to_owned(), "PUT /orders/{id}".to_owned())),
        "{touched_routes:?}"
    );
}

fn list_touched_routes(report_directory: &Path) -> Result<Vec<(String, String)>, String> {
    let view_data = read_report_file(report_directory, "view-data.json")?;
    let units = view_data["review"]["units"]
        .as_array()
        .cloned()
        .unwrap_or_default();

    Ok(units
        .iter()
        .filter(|unit| unit["kind"] == "page")
        .flat_map(|unit| {
            let page_route = unit["title"].as_str().unwrap_or_default().to_owned();
            let paths = unit["paths"].as_array().cloned().unwrap_or_default();

            paths
                .iter()
                .map(|path| {
                    (
                        page_route.clone(),
                        path["label"].as_str().unwrap_or_default().to_owned(),
                    )
                })
                .collect::<Vec<(String, String)>>()
        })
        .collect())
}

fn list_missing_extensions(report_directory: &Path) -> Result<Vec<String>, String> {
    let impact = read_report_file(report_directory, "view-data.json")?;
    let changes = impact["changes"].as_array().cloned().unwrap_or_default();
    let mut missing: Vec<String> = changes
        .iter()
        .filter_map(|change| change["id"].as_str())
        .filter(|changed_id| !impact["diffs"][*changed_id].is_string())
        .map(|changed_id| format!("diff of {changed_id}"))
        .collect();

    if impact["source_url"] != SOURCE_URL_TEMPLATE {
        missing.push("source_url".to_owned());
    }

    if impact["architecture"]["map"]["projects"]
        .as_array()
        .is_none_or(Vec::is_empty)
    {
        missing.push("architecture.map".to_owned());
    }

    Ok(missing)
}

fn read_report_file(report_directory: &Path, file_name: &str) -> Result<serde_json::Value, String> {
    let text = std::fs::read_to_string(report_directory.join(file_name))
        .map_err(|error| format!("{file_name}: {error}"))?;

    serde_json::from_str(&text).map_err(|error| format!("{file_name}: {error}"))
}

#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn analyze_keeps_both_snapshots_for_later_questions() {
    let workspace = tempfile::tempdir().unwrap();
    let report_directory = analyze_changed_repository(workspace.path()).unwrap();
    let impact = read_report_file(&report_directory, "view-data.json").unwrap();
    let head: digua_core::schema::Snapshot =
        serde_json::from_value(read_report_file(&report_directory, "head-snapshot.json").unwrap())
            .unwrap();
    let base: digua_core::schema::Snapshot =
        serde_json::from_value(read_report_file(&report_directory, "base-snapshot.json").unwrap())
            .unwrap();

    assert_eq!(Some(head.revision.as_str()), impact["head"].as_str());
    assert_eq!(Some(base.revision.as_str()), impact["base"].as_str());
    assert_ne!(head.symbols.len(), 0);
}

#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn dependency_map_puts_the_backend_below_the_frontend_folders_calling_it() {
    let workspace = tempfile::tempdir().unwrap();
    let report_directory = analyze_changed_repository(workspace.path()).unwrap();
    let view_data = read_report_file(&report_directory, "view-data.json").unwrap();
    let root = &view_data["architecture"]["dependencies"]["levels"][0];
    let edges: Vec<String> = root["edges"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|edge| {
            format!("{} > {} ({})", edge["from"], edge["to"], edge["count"]).replace('"', "")
        })
        .collect();
    let ranks: Vec<String> = root["units"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|unit| format!("{} {}", unit["id"], unit["rank"]).replace('"', ""))
        .collect();

    assert_eq!(
        edges,
        [
            "frontend:api > backend:Shop.Api (1)",
            "frontend:orders > backend:Shop.Api (1)",
            "frontend:orders > frontend:api (1)",
            "frontend:src > frontend:orders (2)",
        ]
    );
    assert_eq!(
        ranks,
        [
            "frontend:src 0",
            "frontend:api 2",
            "frontend:orders 1",
            "backend:Shop.Api 3",
        ]
    );
}
