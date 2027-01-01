//! 功能：用指令查報告
//! 規則：查相依地圖，不給名稱就回最上層，給資料夾名稱就回那一層，回答包含違規和怎麼解開循環

#![cfg(unix)]

use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use serde_json::Value;

use crate::fixtures::dependency_query::{TestResult, describe_edges, run_git};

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

/// 不給名稱，回最上層的線和引用數，並指出 orders 連到 api 違反 orders-not-api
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

/// 查 orders，回這個資料夾裡的 8 個檔案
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

/// 查的是類別，沒有下一層，訊息請人改用 `digua query symbol`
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
