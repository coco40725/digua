//! 功能：用指令查報告
//! 規則：查相依地圖時名稱對到好幾個，就列出候選讓人再挑，不會自己選一個

use serde_json::{Value, json};

use crate::fixtures::query::run_query;
use crate::fixtures::sample_report::{parse_stdout, write_snapshot_report};

/// 兩個專案都有 `OrderHelper`，查它會列出兩個候選，結束碼是 2；查 `Shop.Api` 只有一個，直接回答
#[test]
fn a_name_shared_by_two_projects_exits_with_both_candidates() {
    let report = tempfile::tempdir().unwrap();
    let snapshot = json!({
        "schema_version": 1,
        "revision": "head",
        "extractor": { "id": "test", "version": "0" },
        "projects": [
            { "path": "Shop.Api/Shop.Api.csproj", "assembly": "Shop.Api", "status": "analyzed" },
            { "path": "Shop.Jobs/Shop.Jobs.csproj", "assembly": "Shop.Jobs", "status": "analyzed" },
        ],
        "symbols": [build_helper("Shop.Api"), build_helper("Shop.Jobs")],
        "edges": [],
        "db_access": [],
        "unresolved": [],
    });

    write_snapshot_report(report.path(), snapshot).unwrap();

    let ambiguous = run_query(report.path(), &["deps", "OrderHelper"]).unwrap();
    let only = run_query(report.path(), &["deps", "Shop.Api"]).unwrap();
    let answer = parse_stdout(&ambiguous).unwrap();
    let candidate_names: Vec<&str> = answer["candidates"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|candidate| candidate["name"].as_str())
        .collect();

    assert_eq!(ambiguous.status.code(), Some(2));
    assert_eq!(candidate_names, ["OrderHelper"; 2]);
    assert_ne!(answer["candidates"][0]["id"], answer["candidates"][1]["id"]);
    assert_eq!(only.status.code(), Some(0));
}

fn build_helper(project: &str) -> Value {
    json!({
        "id": format!("cs:{project}:M:{project}.OrderHelper.Load"),
        "kind": "method",
        "name": "OrderHelper.Load",
        "location": { "path": format!("{project}/OrderHelper.cs"), "start_line": 1, "end_line": 2 },
        "body_hash": "same",
    })
}
