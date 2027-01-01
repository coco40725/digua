use std::io::{self};
use std::path::{Path, PathBuf};
use std::process::Command;

pub const BACKEND_SERVICE: &str = "backend/Shop.Api/Orders/OrderService.cs";

pub const SOURCE_URL_TEMPLATE: &str =
    "https://gitlab.example.com/shop/-/blob/{revision}/{path}#L{line}";

pub fn export_fixture(source: &Path, destination: &Path) -> io::Result<()> {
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

pub fn run_git(repository: &Path, arguments: &[&str]) -> io::Result<()> {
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

pub fn create_changed_repository(root: &Path) -> io::Result<PathBuf> {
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

pub fn read_extractor_path(variable: &str) -> Result<String, String> {
    std::env::var(variable)
        .map_err(|_| format!("set {variable} to the built extractor before running this test"))
}

pub fn analyze_changed_repository(root: &Path) -> Result<PathBuf, String> {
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

pub fn read_report_file(
    report_directory: &Path,
    file_name: &str,
) -> Result<serde_json::Value, String> {
    let text = std::fs::read_to_string(report_directory.join(file_name))
        .map_err(|error| format!("{file_name}: {error}"))?;

    serde_json::from_str(&text).map_err(|error| format!("{file_name}: {error}"))
}
