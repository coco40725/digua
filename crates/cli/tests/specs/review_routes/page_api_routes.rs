//! 功能：MR 審核的路徑
//! 規則：每個受影響的頁面，都列出它用到的 API 路徑

use std::path::Path;

use crate::fixtures::monorepo::{analyze_changed_repository, read_report_file};

/// `/orders` 走 `Query.orders`，`/orders/:id/edit` 走 `PUT /orders/{id}`（要先 build 兩個 extractor 才會跑）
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
