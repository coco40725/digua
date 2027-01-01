//! 功能：相依地圖
//! 規則：前端資料夾和後端專案分開排層級，前端連到後端的線也畫出來

use crate::fixtures::monorepo::{analyze_changed_repository, read_report_file};

/// 前端的 `orders` 和 `api` 都連到後端的 `Shop.Api`，`orders` 也用到 `api`（要先 build 兩個 extractor 才會跑）
#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn dependency_map_ranks_frontend_folders_and_backend_projects_separately() {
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
        ]
    );
    assert_eq!(
        ranks,
        ["frontend:api 1", "frontend:orders 0", "backend:Shop.Api 0"]
    );
    assert!(view_data["architecture"]["dependencies"]["skipped_root_files"].as_u64() > Some(0));
}
