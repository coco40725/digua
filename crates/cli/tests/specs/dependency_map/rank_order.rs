//! 功能：相依地圖
//! 規則：被用到的排在下面，前端和後端各自從最上面排起

#![cfg(unix)]

use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::Value;

use crate::fixtures::dependency_query::{TestResult, describe_edges, run_git};

/// 實際分析 C# 專案，Host 和 Jobs 都用到 Shop，Shop 排在兩者下面。（要先 build extractor，平常不跑）
#[test]
#[ignore = "needs the C# extractor built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR"]
fn csharp_projects_reference_the_shared_project_below_them() {
    let workspace = tempfile::tempdir().unwrap();
    let report = analyze_call_graph_fixture(workspace.path()).unwrap();
    let output = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(["query", "deps", "--report"])
        .arg(&report)
        .output()
        .unwrap();
    let answer: Value = serde_json::from_slice(&output.stdout).unwrap();
    let ranks: Vec<String> = answer["units"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|unit| format!("{} {}", unit["id"], unit["rank"]).replace('"', ""))
        .collect();
    let edges = describe_edges(&answer["edges"]);

    assert_eq!(
        ranks,
        [
            "backend:Shop 1",
            "backend:Shop.Host 0",
            "backend:Shop.Jobs 0"
        ]
    );
    assert!(
        edges.contains(&"backend:Shop.Host > backend:Shop (11)".to_owned()),
        "{edges:?}"
    );
    assert!(
        edges.contains(&"backend:Shop.Jobs > backend:Shop (4)".to_owned()),
        "{edges:?}"
    );
    assert!(
        edges.contains(&"backend:Shop > database (68)".to_owned()),
        "{edges:?}"
    );
}

fn analyze_call_graph_fixture(root: &Path) -> TestResult<PathBuf> {
    let repository = root.join("call-graph");
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/csharp/call-graph");
    let extractor = std::env::var("DIGUA_E2E_CSHARP_EXTRACTOR")?;
    let report = root.join("report");

    export_folder(&fixture, &repository)?;
    run_git(&repository, &["init", "--quiet"])?;
    run_git(&repository, &["add", "."])?;
    run_git(&repository, &["commit", "--quiet", "-m", "call graph"])?;

    let status = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args([
            "analyze",
            "--base",
            "HEAD",
            "--head",
            "HEAD",
            "--csharp-extractor",
            &extractor,
        ])
        .arg("--repo")
        .arg(&repository)
        .arg("--out")
        .arg(&report)
        .status()?;

    if !status.success() {
        return Err("digua analyze failed".into());
    }

    Ok(report)
}

fn export_folder(source: &Path, destination: &Path) -> TestResult<()> {
    std::fs::create_dir_all(destination)?;

    for entry in std::fs::read_dir(source)? {
        let entry = entry?;
        let target = destination.join(entry.file_name());

        if entry.file_type()?.is_dir() {
            export_folder(&entry.path(), &target)?;
        } else {
            std::fs::copy(entry.path(), target)?;
        }
    }

    Ok(())
}
