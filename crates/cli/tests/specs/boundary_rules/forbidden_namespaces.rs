//! 功能：相依規則
//! 規則：C# 測試裡寫的「不能用某個 namespace」，有用到就標成違規；規則沒提到的線不受影響

#![cfg(unix)]

use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::Value;

const SKIPPED_FOLDERS: [&str; 2] = ["bin", "obj"];

const POSTBACK_CLASS: &str = "cs:Shop.Postback.MesPostback";

const ORDER_FORM_CLASS: &str = "cs:Shop.Forms.Orders.OrderForm";

/// 實際分析 C# 專案，`MesPostback` 用到 `OrderForm` 的線標成違規，指出是 `PostbackRules.Postback_DoesNotUseForms`（要先 build extractor 才會跑）
#[test]
#[ignore = "needs the C# extractor built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR"]
fn an_archunit_style_rule_in_a_test_guards_the_line_it_names_and_reports_the_use_that_breaks_it() {
    let workspace = tempfile::tempdir().unwrap();
    let report_directory = analyze_fixture(workspace.path()).unwrap();
    let view_text = std::fs::read_to_string(report_directory.join("view-data.json")).unwrap();
    let view_data: Value = serde_json::from_str(&view_text).unwrap();
    let dependencies = &view_data["architecture"]["dependencies"];
    let edge = find_class_edge(dependencies, POSTBACK_CLASS, ORDER_FORM_CLASS).unwrap();
    let violated_names: Vec<&str> = edge["violated_rules"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|index| {
            let rule_index = usize::try_from(index.as_u64()?).ok()?;

            dependencies["boundary_rules"][rule_index]["name"].as_str()
        })
        .collect();

    assert_eq!(edge["violation"], true, "{edge}");
    assert_eq!(violated_names, ["PostbackRules.Postback_DoesNotUseForms"]);
}

fn export_fixture(from: &Path, to: &Path) -> io::Result<()> {
    std::fs::create_dir_all(to)?;

    for entry in std::fs::read_dir(from)? {
        let entry = entry?;
        let name = entry.file_name();
        let is_skipped = SKIPPED_FOLDERS.iter().any(|skipped| name == *skipped);

        if entry.file_type()?.is_dir() && !is_skipped {
            export_fixture(&entry.path(), &to.join(&name))?;
        } else if !is_skipped {
            std::fs::copy(entry.path(), to.join(&name))?;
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

fn analyze_fixture(root: &Path) -> Result<PathBuf, String> {
    let fixture =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/csharp/architecture-rules");
    let repository = root.join("repo");
    let report_directory = root.join("report");
    let csharp_extractor = std::env::var("DIGUA_E2E_CSHARP_EXTRACTOR")
        .map_err(|_| "set DIGUA_E2E_CSHARP_EXTRACTOR to the built extractor".to_owned())?;

    export_fixture(&fixture, &repository).map_err(|error| error.to_string())?;
    run_git(&repository, &["init", "--quiet"]).map_err(|error| error.to_string())?;
    run_git(&repository, &["add", "."]).map_err(|error| error.to_string())?;
    run_git(&repository, &["commit", "--quiet", "-m", "rules"])
        .map_err(|error| error.to_string())?;

    let status = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(["analyze", "--base", "HEAD", "--head", "HEAD"])
        .arg("--repo")
        .arg(&repository)
        .args(["--csharp-extractor", &csharp_extractor])
        .arg("--out")
        .arg(&report_directory)
        .status()
        .map_err(|error| error.to_string())?;

    status
        .success()
        .then_some(report_directory)
        .ok_or_else(|| "digua analyze failed".to_owned())
}

fn find_class_edge(dependencies: &Value, from: &str, to: &str) -> Option<Value> {
    dependencies["levels"]
        .as_array()?
        .iter()
        .flat_map(|level| level["edges"].as_array().into_iter().flatten())
        .find(|edge| edge["from"] == from && edge["to"] == to)
        .cloned()
}
