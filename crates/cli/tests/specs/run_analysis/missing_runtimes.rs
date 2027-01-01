//! 功能：執行和取消分析
//! 規則：repo 需要的 .NET 或 Node 找不到時，還沒開始讀就停下來，並說怎麼安裝

#![cfg(unix)]

use std::path::Path;
use std::process::{Command, Output};

use crate::fixtures::start_page::run_review;
use crate::fixtures::start_page_fixture::{StartPageFixture, TestResult, link_programs, run_git};

/// 用指令分析，訊息指出是 `src/Shop/Shop.csproj` 需要 .NET SDK，沒有產生報告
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

/// 從起始頁分析，訊息指出 `src/Shop.csproj` 需要 .NET SDK 並附安裝方式，extractor 沒有跑
#[test]
fn a_csharp_repo_fails_before_extracting_and_says_how_to_install_dotnet() {
    let fixture = StartPageFixture::new().unwrap();
    let project = fixture.repository.join("src/Shop.csproj");

    std::fs::write(&project, "<Project Sdk=\"Microsoft.NET.Sdk\" />\n").unwrap();
    run_git(&fixture.repository, &["add", "."]).unwrap();
    run_git(&fixture.repository, &["commit", "--quiet", "-m", "csharp"]).unwrap();

    let server = fixture.start_server_lacking_dotnet().unwrap();
    let failed = run_review(&fixture, &server.address).unwrap();
    let message = failed["message"].as_str().unwrap_or_default();

    assert_eq!(failed["state"], "failed", "{failed}");
    assert!(
        message.starts_with(
            ".NET SDK was not found, and this repo needs it: it has C# projects (src/Shop.csproj).\nInstall .NET SDK: "
        ),
        "{message}"
    );
    assert!(!fixture.extractor_calls_file().exists());
}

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

    link_programs(&tools, &["git"])?;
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
