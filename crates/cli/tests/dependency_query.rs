#![allow(clippy::disallowed_methods, clippy::disallowed_types)]
#![cfg(unix)]

use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use serde_json::Value;

type TestResult<T> = Result<T, Box<dyn std::error::Error>>;

const ORDERS_NOT_API: &str = r#"[{"tool": "dependency-cruiser", "path": "frontend/.dependency-cruiser.cjs", "status": "read", "rules": [{"name": "orders-not-api", "checks": [{"from": "frontend/src/orders/OrderForm.tsx", "to": "frontend/src/api/orderApi.ts", "violation": true}]}]}]"#;

struct AnalyzedShop {
    root: tempfile::TempDir,
    analysis: Output,
}

impl AnalyzedShop {
    fn new() -> TestResult<Self> {
        let root = tempfile::tempdir()?;
        let repository = root.path().join("shop");
        let runtime = write_replay_runtime(root.path())?;

        std::fs::create_dir_all(&repository)?;
        std::fs::write(repository.join("README.md"), "shop\n")?;
        run_git(&repository, &["init", "--quiet"])?;
        run_git(&repository, &["add", "."])?;
        run_git(&repository, &["commit", "--quiet", "-m", "shop"])?;

        let analysis = Command::new(env!("CARGO_BIN_EXE_digua"))
            .args(["analyze", "--base", "HEAD", "--head", "HEAD"])
            .arg("--repo")
            .arg(&repository)
            .arg("--typescript-extractor")
            .arg(root.path().join("replay.cjs"))
            .arg("--out")
            .arg(root.path().join("report"))
            .env("DIGUA_NODE", runtime)
            .output()?;

        Ok(Self { root, analysis })
    }

    fn report(&self) -> PathBuf {
        self.root.path().join("report")
    }

    fn answer_dependencies(&self, unit: Option<&str>) -> TestResult<(Option<i32>, Value)> {
        let output = Command::new(env!("CARGO_BIN_EXE_digua"))
            .args(["query", "deps"])
            .args(unit)
            .arg("--report")
            .arg(self.report())
            .output()?;
        let answer = serde_json::from_slice(&output.stdout).unwrap_or(Value::Null);

        Ok((output.status.code(), answer))
    }
}

fn write_replay_runtime(root: &Path) -> TestResult<PathBuf> {
    let fixture =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../viewer/e2e/fixtures/head-snapshot.json");
    let mut ruled: Value = serde_json::from_str(&std::fs::read_to_string(fixture)?)?;
    let snapshot = root.join("ruled-snapshot.json");

    ruled["boundary_configs"] = serde_json::from_str(ORDERS_NOT_API)?;
    std::fs::write(&snapshot, serde_json::to_string(&ruled)?)?;

    let runtime = root.join("replay-node.sh");
    let script = format!("#!/bin/sh\ncat > /dev/null\ncat '{}'\n", snapshot.display());

    std::fs::write(&runtime, script)?;
    std::fs::set_permissions(&runtime, std::fs::Permissions::from_mode(0o755))?;
    std::fs::write(root.join("replay.cjs"), "")?;

    Ok(runtime)
}

fn run_git(repository: &Path, arguments: &[&str]) -> TestResult<()> {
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

    Err(format!("git {arguments:?} failed").into())
}

fn describe_edges(edges: &Value) -> Vec<String> {
    edges
        .as_array()
        .into_iter()
        .flatten()
        .map(|edge| {
            format!("{} > {} ({})", edge["from"], edge["to"], edge["count"]).replace('"', "")
        })
        .collect()
}

#[test]
fn query_deps_answers_the_top_level_with_counts_and_violations() {
    let shop = AnalyzedShop::new().unwrap();
    let (exit_code, answer) = shop.answer_dependencies(None).unwrap();
    let edges = describe_edges(&answer["edges"]);

    assert!(
        shop.analysis.status.success(),
        "{}",
        String::from_utf8_lossy(&shop.analysis.stderr)
    );
    assert_eq!(exit_code, Some(0));
    assert!(
        edges.contains(&"frontend:orders > backend:Shop.Api (3)".to_owned()),
        "{edges:?}"
    );
    assert!(
        edges.contains(&"backend:Shop.Api > database (6)".to_owned()),
        "{edges:?}"
    );
    assert_eq!(
        describe_edges(&answer["violations"]),
        ["frontend:orders > frontend:api (1)"]
    );
    assert_eq!(answer["boundary_rules"][0]["name"], "orders-not-api");
    assert_eq!(answer["skipped_test_classes"], 1);
}

#[test]
fn query_deps_opens_a_folder_by_name() {
    let shop = AnalyzedShop::new().unwrap();
    let (exit_code, answer) = shop.answer_dependencies(Some("orders")).unwrap();
    let unit_kinds: Vec<&str> = answer["units"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|unit| unit["kind"].as_str())
        .collect();

    assert_eq!(exit_code, Some(0));
    assert_eq!(answer["scope"]["id"], "frontend:orders");
    assert_eq!(unit_kinds, ["class"; 8]);
}

#[test]
fn query_deps_on_a_class_points_to_the_symbol_query() {
    let shop = AnalyzedShop::new().unwrap();
    let output = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(["query", "deps", "OrderService", "--report"])
        .arg(shop.report())
        .output()
        .unwrap();
    let message = String::from_utf8_lossy(&output.stderr);

    assert_eq!(output.status.code(), Some(1));
    assert!(message.contains("digua query symbol"), "{message}");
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
        edges.contains(&"backend:Shop > database (61)".to_owned()),
        "{edges:?}"
    );
}
