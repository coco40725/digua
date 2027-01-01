//! 功能：打開報告
//! 規則：報告帶著每個改動的 diff、原始碼連結和架構圖

use std::path::Path;

use crate::fixtures::monorepo::{
    SOURCE_URL_TEMPLATE, analyze_changed_repository, read_report_file,
};

/// 分析前後端同在一起的 repo，三樣都在報告裡（要先 build 兩個 extractor 才會跑）
#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn report_carries_diffs_source_url_and_system_map_for_the_viewer() {
    let workspace = tempfile::tempdir().unwrap();
    let report_directory = analyze_changed_repository(workspace.path()).unwrap();

    assert_eq!(
        list_missing_extensions(&report_directory).unwrap(),
        Vec::<String>::new()
    );
}

fn list_missing_extensions(report_directory: &Path) -> Result<Vec<String>, String> {
    let impact = read_report_file(report_directory, "view-data.json")?;
    let changes = impact["changes"].as_array().cloned().unwrap_or_default();
    let mut missing: Vec<String> = changes
        .iter()
        .filter_map(|change| change["id"].as_str())
        .filter(|changed_id| !impact["diffs"][*changed_id].is_string())
        .map(|changed_id| format!("diff of {changed_id}"))
        .collect();

    if impact["source_url"] != SOURCE_URL_TEMPLATE {
        missing.push("source_url".to_owned());
    }

    if impact["architecture"]["map"]["projects"]
        .as_array()
        .is_none_or(Vec::is_empty)
    {
        missing.push("architecture.map".to_owned());
    }

    Ok(missing)
}
