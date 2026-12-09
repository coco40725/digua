use std::collections::BTreeSet;
use std::path::Path;

use serde::{Deserialize, Serialize};
use serde_json::Value;

const IMPACT_FILE: &str = "impact.json";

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
        let impact_path = report_folder.join(IMPACT_FILE);
        let impact_text = std::fs::read_to_string(&impact_path)
            .map_err(|error| format!("{} could not be read: {error}", impact_path.display()))?;
        let impact: Value = serde_json::from_str(&impact_text)
            .map_err(|error| format!("{} is not JSON: {error}", impact_path.display()))?;

        Ok(Self::compute(&impact))
    }

    pub fn compute(impact: &Value) -> Self {
        let system_map = &impact["system_map"];

        Self {
            frontend_projects: count_projects(system_map, "frontend"),
            backend_projects: count_projects(system_map, "backend"),
            tables: count_tables(impact),
            services: count_services(impact),
            entrypoints: list_items(&system_map["entrypoints"]).len(),
            added: count_changes(impact, "added"),
            modified: count_changes(impact, "body"),
            removed: count_changes(impact, "removed"),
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

fn count_tables(impact: &Value) -> usize {
    impact["schema"]
        .as_array()
        .or_else(|| impact["tables"].as_array())
        .map_or(0, Vec::len)
}

fn count_services(impact: &Value) -> usize {
    let services: BTreeSet<&str> = list_items(&impact["external_calls"])
        .iter()
        .filter_map(|call| call["service"].as_str())
        .collect();

    services.len()
}

fn count_changes(impact: &Value, change_kind: &str) -> usize {
    list_items(&impact["changes"])
        .iter()
        .filter(|change| change["change"] == change_kind)
        .count()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_summary_counts_regions_tables_services_and_change_kinds() {
        let impact = json!({
            "system_map": {
                "projects": [{ "region": "frontend" }, { "region": "backend" }, { "region": "backend" }],
                "entrypoints": [{}, {}, {}],
            },
            "schema": [{ "name": "orders" }],
            "tables": [{ "table": "orders" }, { "table": "users" }],
            "external_calls": [{ "service": "es" }, { "service": "es" }, { "service": "s3" }],
            "changes": [{ "change": "added" }, { "change": "body" }, { "change": "body" }, { "change": "removed" }],
        });

        assert_eq!(
            ReportSummary::compute(&impact),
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

    #[test]
    fn without_a_schema_the_touched_tables_count_and_missing_parts_are_zero() {
        let impact = json!({ "tables": [{ "table": "orders" }] });

        assert_eq!(
            ReportSummary::compute(&impact),
            ReportSummary {
                tables: 1,
                ..ReportSummary::default()
            }
        );
    }
}
