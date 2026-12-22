use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::change_request::ChangeRequest;
use crate::report_summary::{ReportSummary, VIEW_DATA_FILE};

const SOURCE_FILE: &str = "source.json";
pub const DIGUA_VERSION: &str = env!("CARGO_PKG_VERSION");

/// 起始頁做出的報告：哪個 repo、哪兩個 commit、哪一段變更、哪一版 digua 和 extractor 做的、規模多大，存在 `source.json`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReportSource {
    pub title: String,
    pub base_sha: String,
    pub head_sha: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary: Option<ReportSummary>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub digua_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub analyzer_fingerprint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extraction_fingerprint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub request: Option<ChangeRequest>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repository: Option<PathBuf>,
}

impl ReportSource {
    pub fn find(report_folder: &Path) -> Result<Option<Self>, String> {
        let source_path = report_folder.join(SOURCE_FILE);

        if !source_path.exists() || !report_folder.join(VIEW_DATA_FILE).exists() {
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

    pub fn is_current_build(&self, analyzer_fingerprint: &str) -> bool {
        self.analyzer_fingerprint.as_deref() == Some(analyzer_fingerprint)
    }

    pub fn is_reusable(&self, base_sha: &str, head_sha: &str, analyzer_fingerprint: &str) -> bool {
        self.is_current_build(analyzer_fingerprint) && self.is_same_change(base_sha, head_sha)
    }

    pub fn describe_rerun(&self, repository: &Path) -> Option<Value> {
        let request = self.request.as_ref()?;
        let mut job = serde_json::to_value(request).ok()?;
        let job_fields = job.as_object_mut()?;

        job_fields.insert("repository".to_owned(), json!(repository));
        job_fields.insert("title".to_owned(), json!(self.title));
        job_fields.insert("force".to_owned(), json!(true));

        Some(job)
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

        if !is_report_source(&source_path) {
            return Ok(());
        }

        std::fs::remove_file(&source_path)
            .map_err(|error| format!("{} could not be removed: {error}", source_path.display()))
    }
}

fn is_report_source(source_path: &Path) -> bool {
    std::fs::read_to_string(source_path)
        .is_ok_and(|source_text| serde_json::from_str::<ReportSource>(&source_text).is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    const CURRENT_FINGERPRINT: &str = "0.1.0+1111.2222";

    fn build_source() -> ReportSource {
        ReportSource {
            title: "#12 Add login".to_owned(),
            base_sha: "aaa".to_owned(),
            head_sha: "bbb".to_owned(),
            summary: None,
            digua_version: Some(DIGUA_VERSION.to_owned()),
            analyzer_fingerprint: Some(CURRENT_FINGERPRINT.to_owned()),
            extraction_fingerprint: None,
            request: None,
            repository: None,
        }
    }

    #[test]
    fn a_saved_source_is_found_only_next_to_a_finished_report() {
        let folder = tempfile::tempdir().unwrap();

        build_source().save(folder.path()).unwrap();

        assert_eq!(ReportSource::find(folder.path()).unwrap(), None);

        std::fs::write(folder.path().join(VIEW_DATA_FILE), "{}").unwrap();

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

    #[test]
    fn a_rerun_repeats_the_recorded_change_and_skips_the_cache() {
        let recorded = ReportSource {
            request: Some(ChangeRequest {
                base: "origin/main".to_owned(),
                head: "origin/feature".to_owned(),
                merge_request: Some(12),
                remote_ref: None,
                architecture_only: false,
            }),
            ..build_source()
        };
        let rerun = recorded.describe_rerun(Path::new("/work/shop"));

        assert_eq!(
            rerun,
            Some(json!({
                "repository": "/work/shop",
                "title": "#12 Add login",
                "base": "origin/main",
                "head": "origin/feature",
                "merge_request": 12,
                "architecture_only": false,
                "force": true,
            }))
        );
        assert_eq!(build_source().describe_rerun(Path::new("/work/shop")), None);
    }

    #[test]
    fn a_report_made_by_another_analyzer_build_is_not_reused() {
        let current = build_source();
        let rebuilt = ReportSource {
            analyzer_fingerprint: Some("0.1.0+1111.3333".to_owned()),
            ..build_source()
        };
        let versioned_only = ReportSource {
            analyzer_fingerprint: None,
            ..build_source()
        };

        assert!(current.is_reusable("aaa", "bbb", CURRENT_FINGERPRINT));
        assert!(!current.is_reusable("aaa", "ccc", CURRENT_FINGERPRINT));
        assert!(!rebuilt.is_reusable("aaa", "bbb", CURRENT_FINGERPRINT));
        assert!(!versioned_only.is_reusable("aaa", "bbb", CURRENT_FINGERPRINT));
    }
}
