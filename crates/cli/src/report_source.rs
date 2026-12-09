use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::report_summary::ReportSummary;

const SOURCE_FILE: &str = "source.json";
const IMPACT_FILE: &str = "impact.json";

/// 起始頁做出的報告是哪兩個 commit 比出來的與它的規模，存在報告資料夾的 `source.json`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReportSource {
    pub title: String,
    pub base_sha: String,
    pub head_sha: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary: Option<ReportSummary>,
}

impl ReportSource {
    pub fn find(report_folder: &Path) -> Result<Option<Self>, String> {
        let source_path = report_folder.join(SOURCE_FILE);

        if !source_path.exists() || !report_folder.join(IMPACT_FILE).exists() {
            return Ok(None);
        }

        let source_text = std::fs::read_to_string(&source_path)
            .map_err(|error| format!("{} could not be read: {error}", source_path.display()))?;

        serde_json::from_str(&source_text)
            .map(Some)
            .map_err(|error| format!("{} is not a report source: {error}", source_path.display()))
    }

    pub fn is_same_change(&self, base_sha: &str, head_sha: &str) -> bool {
        self.base_sha == base_sha && self.head_sha == head_sha
    }

    pub fn save(&self, report_folder: &Path) -> Result<(), String> {
        let source_text = serde_json::to_string_pretty(self)
            .map_err(|error| format!("report source could not be serialized: {error}"))?;
        let source_path = report_folder.join(SOURCE_FILE);

        std::fs::write(&source_path, source_text)
            .map_err(|error| format!("{} could not be written: {error}", source_path.display()))
    }

    pub fn remove(report_folder: &Path) -> Result<(), String> {
        let source_path = report_folder.join(SOURCE_FILE);

        if !source_path.exists() {
            return Ok(());
        }

        std::fs::remove_file(&source_path)
            .map_err(|error| format!("{} could not be removed: {error}", source_path.display()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn build_source() -> ReportSource {
        ReportSource {
            title: "#12 Add login".to_owned(),
            base_sha: "aaa".to_owned(),
            head_sha: "bbb".to_owned(),
            summary: None,
        }
    }

    #[test]
    fn a_saved_source_is_found_only_next_to_a_finished_report() {
        let folder = tempfile::tempdir().unwrap();

        build_source().save(folder.path()).unwrap();

        assert_eq!(ReportSource::find(folder.path()).unwrap(), None);

        std::fs::write(folder.path().join(IMPACT_FILE), "{}").unwrap();

        assert_eq!(
            ReportSource::find(folder.path()).unwrap(),
            Some(build_source())
        );
    }

    #[test]
    fn a_new_commit_on_either_side_is_a_different_change() {
        let source = build_source();

        assert!(source.is_same_change("aaa", "bbb"));
        assert!(!source.is_same_change("aaa", "ccc"));
        assert!(!source.is_same_change("zzz", "bbb"));
    }
}
