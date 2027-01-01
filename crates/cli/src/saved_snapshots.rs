use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use digua_core::schema::Snapshot;

use crate::report_source::ReportSource;

const BASE_SNAPSHOT_FILE: &str = "base-snapshot.json";
const HEAD_SNAPSHOT_FILE: &str = "head-snapshot.json";

/// 同一個 repo 存過的報告裡，用同一套 extractor 和執行環境抽出的完整快照，照 commit 找。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SavedSnapshots {
    snapshot_paths_by_revision: BTreeMap<String, PathBuf>,
}

impl SavedSnapshots {
    pub fn list(project_folder: &Path, extraction_fingerprint: &str) -> Self {
        let Ok(report_entries) = std::fs::read_dir(project_folder) else {
            return Self::default();
        };
        let snapshot_paths_by_revision = report_entries
            .flatten()
            .flat_map(|entry| list_report_snapshots(&entry.path(), extraction_fingerprint))
            .collect();

        Self {
            snapshot_paths_by_revision,
        }
    }

    pub fn find(&self, revision: &str) -> Option<Snapshot> {
        let snapshot_path = self.snapshot_paths_by_revision.get(revision)?;

        match load_snapshot(snapshot_path) {
            Ok(snapshot) if snapshot.revision == revision => Some(snapshot),
            Ok(_) => None,
            Err(message) => {
                eprintln!("digua: extracting {revision} again because {message}");

                None
            }
        }
    }
}

fn list_report_snapshots(
    report_folder: &Path,
    extraction_fingerprint: &str,
) -> Vec<(String, PathBuf)> {
    let Ok(Some(source)) = ReportSource::find(report_folder) else {
        return Vec::new();
    };

    if source.extraction_fingerprint.as_deref() != Some(extraction_fingerprint) {
        return Vec::new();
    }

    [
        (source.base_sha, report_folder.join(BASE_SNAPSHOT_FILE)),
        (source.head_sha, report_folder.join(HEAD_SNAPSHOT_FILE)),
    ]
    .into_iter()
    .filter(|(_, snapshot_path)| snapshot_path.exists())
    .collect()
}

fn load_snapshot(snapshot_path: &Path) -> Result<Snapshot, String> {
    let snapshot_text = std::fs::read_to_string(snapshot_path)
        .map_err(|error| format!("{} could not be read: {error}", snapshot_path.display()))?;

    serde_json::from_str(&snapshot_text)
        .map_err(|error| format!("{} is not a snapshot: {error}", snapshot_path.display()))
}

/// 功能：執行和取消分析
/// 規則：讀過的 commit 不會再讀一次，除非 extractor 換了或存檔壞了
#[cfg(test)]
mod saved_snapshots_tests {
    use super::*;

    const BASE: &str = "1111111111111111111111111111111111111111";

    const HEAD: &str = "2222222222222222222222222222222222222222";

    const EXTRACTION: &str = "00000000000000aa.00000000000000bb";

    /// 存過的版本，不論當時是改動前還是改動後都找得到；沒存過的找不到
    #[test]
    fn a_revision_saved_with_the_same_extractors_is_found_on_either_side() {
        let project = tempfile::tempdir().unwrap();

        save_report(&project.path().join("mr-12"), Some(EXTRACTION));

        let saved_snapshots = SavedSnapshots::list(project.path(), EXTRACTION);

        assert_eq!(
            saved_snapshots.find(BASE).map(|snapshot| snapshot.revision),
            Some(BASE.to_owned())
        );
        assert_eq!(
            saved_snapshots.find(HEAD).map(|snapshot| snapshot.revision),
            Some(HEAD.to_owned())
        );
        assert!(
            saved_snapshots
                .find("3333333333333333333333333333333333333333")
                .is_none()
        );
    }

    /// 別版 extractor 讀的，或舊報告沒記錄版本的，都不拿來用
    #[test]
    fn snapshots_from_other_extractors_or_older_reports_are_not_used() {
        let project = tempfile::tempdir().unwrap();

        save_report(
            &project.path().join("mr-12"),
            Some("00000000000000cc.00000000000000bb"),
        );
        save_report(&project.path().join("mr-13"), None);

        assert!(
            SavedSnapshots::list(project.path(), EXTRACTION)
                .find(BASE)
                .is_none()
        );
    }

    /// 存檔內容壞掉就當成沒存過
    #[test]
    fn a_snapshot_file_that_no_longer_parses_is_extracted_again() {
        let project = tempfile::tempdir().unwrap();
        let report_folder = project.path().join("mr-12");

        save_report(&report_folder, Some(EXTRACTION));

        let saved_snapshots = SavedSnapshots::list(project.path(), EXTRACTION);

        std::fs::write(report_folder.join(BASE_SNAPSHOT_FILE), "not json").unwrap();

        assert!(saved_snapshots.find(BASE).is_none());
    }

    fn save_report(report_folder: &Path, extraction_fingerprint: Option<&str>) {
        std::fs::create_dir_all(report_folder).unwrap();
        std::fs::write(report_folder.join("view-data.json"), "{}").unwrap();

        for (revision, file_name) in [(BASE, BASE_SNAPSHOT_FILE), (HEAD, HEAD_SNAPSHOT_FILE)] {
            let snapshot = serde_json::json!({
                "schema_version": 1,
                "revision": revision,
                "extractor": { "id": "test", "version": "0" },
                "projects": [],
                "symbols": [],
                "edges": [],
                "unresolved": [],
            });

            std::fs::write(report_folder.join(file_name), snapshot.to_string()).unwrap();
        }

        let source = ReportSource {
            title: "orders".to_owned(),
            base_sha: BASE.to_owned(),
            head_sha: HEAD.to_owned(),
            summary: None,
            digua_version: None,
            analyzer_fingerprint: None,
            extraction_fingerprint: extraction_fingerprint.map(str::to_owned),
            request: None,
            repository: None,
        };

        source.save(report_folder).unwrap();
    }
}
