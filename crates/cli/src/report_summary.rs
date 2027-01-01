use std::collections::BTreeSet;
use std::path::Path;

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// 報告資料夾裡的 `ViewData` 檔名。
pub const VIEW_DATA_FILE: &str = "view-data.json";

/// 一份報告的規模：前後端專案、資料表、外部服務、入口數，與這次改動的新增、修改、刪除數。
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReportSummary {
    pub frontend_projects: usize,
    pub backend_projects: usize,
    pub tables: usize,
    pub services: usize,
    pub entrypoints: usize,
    pub added: usize,
    pub modified: usize,
    pub removed: usize,
}

impl ReportSummary {
    pub fn load(report_folder: &Path) -> Result<Self, String> {
        let view_data_path = report_folder.join(VIEW_DATA_FILE);
        let view_data_text = std::fs::read_to_string(&view_data_path)
            .map_err(|error| format!("{} could not be read: {error}", view_data_path.display()))?;
        let view_data: Value = serde_json::from_str(&view_data_text)
            .map_err(|error| format!("{} is not JSON: {error}", view_data_path.display()))?;

        Ok(Self::compute(&view_data))
    }

    pub fn compute(view_data: &Value) -> Self {
        let system_map = &view_data["architecture"]["map"];

        Self {
            frontend_projects: count_projects(system_map, "frontend"),
            backend_projects: count_projects(system_map, "backend"),
            tables: count_tables(view_data),
            services: count_services(view_data),
            entrypoints: list_items(&system_map["entrypoints"]).len(),
            added: count_changes(view_data, "added"),
            modified: count_changes(view_data, "body"),
            removed: count_changes(view_data, "removed"),
        }
    }
}

fn list_items(value: &Value) -> &[Value] {
    value.as_array().map_or(&[], Vec::as_slice)
}

fn count_projects(system_map: &Value, region: &str) -> usize {
    list_items(&system_map["projects"])
        .iter()
        .filter(|project| project["region"] == region)
        .count()
}

fn count_tables(view_data: &Value) -> usize {
    view_data["schema"]
        .as_array()
        .or_else(|| view_data["tables"].as_array())
        .map_or(0, Vec::len)
}

fn count_services(view_data: &Value) -> usize {
    let services: BTreeSet<&str> = list_items(&view_data["external_calls"])
        .iter()
        .filter_map(|call| call["service"].as_str())
        .collect();

    services.len()
}

fn count_changes(view_data: &Value, change_kind: &str) -> usize {
    list_items(&view_data["changes"])
        .iter()
        .filter(|change| change["change"] == change_kind)
        .count()
}

/// 功能：最近開過的報告
/// 規則：每份報告附上規模：專案、資料表、外部服務、入口和改動的數量
#[cfg(test)]
mod report_scale_tests {
    use serde_json::json;

    use super::*;

    /// 同一個外部服務被呼叫兩次，只算一個
    #[test]
    fn the_summary_counts_regions_tables_services_and_change_kinds() {
        let view_data = json!({
            "architecture": { "map": {
                "projects": [{ "region": "frontend" }, { "region": "backend" }, { "region": "backend" }],
                "entrypoints": [{}, {}, {}],
            } },
            "schema": [{ "name": "orders" }],
            "tables": [{ "table": "orders" }, { "table": "users" }],
            "external_calls": [{ "service": "es" }, { "service": "es" }, { "service": "s3" }],
            "changes": [{ "change": "added" }, { "change": "body" }, { "change": "body" }, { "change": "removed" }],
        });

        assert_eq!(
            ReportSummary::compute(&view_data),
            ReportSummary {
                frontend_projects: 1,
                backend_projects: 2,
                tables: 1,
                services: 2,
                entrypoints: 3,
                added: 1,
                modified: 2,
                removed: 1,
            }
        );
    }

    /// 讀不到表結構時，改數程式讀寫到的表；缺的項目算 0
    #[test]
    fn without_a_schema_the_touched_tables_count_and_missing_parts_are_zero() {
        let view_data = json!({ "tables": [{ "table": "orders" }] });

        assert_eq!(
            ReportSummary::compute(&view_data),
            ReportSummary {
                tables: 1,
                ..ReportSummary::default()
            }
        );
    }
}
