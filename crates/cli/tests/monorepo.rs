#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

const BACKEND_SERVICE: &str = "backend/Shop.Api/Orders/OrderService.cs";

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

#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn backend_change_reaches_the_frontend_pages_in_the_same_repository() {
    let workspace = tempfile::tempdir().unwrap();
    let repository = create_changed_repository(workspace.path()).unwrap();
    let report_directory = workspace.path().join("report");
    let csharp_extractor = read_extractor_path("DIGUA_E2E_CSHARP_EXTRACTOR").unwrap();
    let typescript_extractor = read_extractor_path("DIGUA_E2E_TYPESCRIPT_EXTRACTOR").unwrap();
    let status = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(["analyze", "--base", "HEAD~1", "--head", "HEAD"])
        .arg("--repo")
        .arg(&repository)
        .args(["--csharp-extractor", &csharp_extractor])
        .args(["--typescript-extractor", &typescript_extractor])
        .arg("--out")
        .arg(&report_directory)
        .status()
        .unwrap();

    assert!(status.success());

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
    let embedded_data = report_html
        .split(r#"<script id="digua-data" type="application/json">"#)
        .nth(1)
        .and_then(|rest| rest.split("</script>").next())
        .unwrap();

    assert!(!report_html.contains("__DIGUA_DATA__"));
    assert!(!embedded_data.contains('<'));
    assert!(
        embedded_data.contains(r#""route": "/orders""#),
        "{embedded_data}"
    );
}
