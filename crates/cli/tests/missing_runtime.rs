#![allow(clippy::disallowed_methods, clippy::disallowed_types)]
#![cfg(unix)]

mod start_support;

use std::path::Path;
use std::process::{Command, Output};

use start_support::{TestResult, link_programs, run_git};

fn create_csharp_repository(root: &Path) -> TestResult<()> {
    let repository = root.join("shop");
    let project_folder = repository.join("src/Shop");

    std::fs::create_dir_all(&project_folder)?;
    run_git(&repository, &["init", "--quiet"])?;
    std::fs::write(
        project_folder.join("Shop.csproj"),
        "<Project Sdk=\"Microsoft.NET.Sdk\" />\n",
    )?;
    std::fs::write(project_folder.join("Order.cs"), "class Order {}\n")?;
    run_git(&repository, &["add", "."])?;

    run_git(&repository, &["commit", "--quiet", "-m", "base"])
}

fn run_analyze_lacking_dotnet(root: &Path, locale: &str) -> TestResult<Output> {
    let tools = root.join("tools");
    let extractor = root.join("digua-extractor-csharp.dll");

    link_programs(&tools, &["git", "tar"])?;
    std::fs::create_dir_all(root.join("home"))?;
    std::fs::write(&extractor, "")?;

    let output = Command::new(env!("CARGO_BIN_EXE_digua"))
        .env_clear()
        .env("PATH", &tools)
        .env("HOME", root.join("home"))
        .env("DIGUA_DOTNET", root.join("missing/dotnet"))
        .env("LANG", locale)
        .arg("analyze")
        .arg("--repo")
        .arg(root.join("shop"))
        .args(["--base", "HEAD", "--head", "HEAD"])
        .arg("--csharp-extractor")
        .arg(&extractor)
        .arg("--out")
        .arg(root.join("report"))
        .output()?;

    Ok(output)
}

#[test]
fn analyze_stops_before_extracting_when_a_csharp_repo_has_no_dotnet() {
    let root = tempfile::tempdir().unwrap();

    create_csharp_repository(root.path()).unwrap();

    let output = run_analyze_lacking_dotnet(root.path(), "zh_TW.UTF-8").unwrap();
    let message = String::from_utf8_lossy(&output.stderr);

    assert!(!output.status.success());
    assert!(
        message.starts_with(
            "digua: 找不到 .NET SDK，這個 repo 需要它：裡面有 C# 專案（src/Shop/Shop.csproj）。\n安裝 .NET SDK："
        ),
        "{message}"
    );
    assert!(message.contains("DIGUA_DOTNET"), "{message}");
    assert!(!root.path().join("report").exists());
}
