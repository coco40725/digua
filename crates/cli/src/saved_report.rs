use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use digua_core::ui_language::UiLanguage;
use serde::Serialize;
use serde_json::Value;

use crate::change_request::ChangeRequest;
use crate::git;
use crate::opened_report::OpenedReport;
use crate::report_cache::compute_project_folder;
#[cfg(test)]
use crate::report_cache::compute_report_folder;
use crate::report_source::ReportSource;
use crate::report_summary::ReportSummary;

const MAX_LISTED_REPORTS: usize = 8;
const SOURCE_FILE: &str = "source.json";

/// 快取裡一個專案做好的報告：資料夾名稱、標題、是不是只看架構、什麼時候做的、head 的 branch、commit 與 commit 時間。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SavedReport {
    label: String,
    title: String,
    architecture_only: bool,
    saved_at: u64,
    head_branch: Option<String>,
    head_sha: String,
    committed_at: Option<u64>,
    summary: Option<ReportSummary>,
    outdated: bool,
    rerun: Option<Value>,
    #[serde(skip)]
    folder: PathBuf,
    #[serde(skip)]
    change: Option<ChangeRequest>,
}

impl SavedReport {
    pub fn list(
        cache_root: &Path,
        repository: &Path,
        analyzer_fingerprint: &str,
        language: UiLanguage,
    ) -> Result<Vec<Self>, String> {
        let project_folder = compute_project_folder(cache_root, repository);

        if !project_folder.is_dir() {
            return Ok(Vec::new());
        }

        let mut saved_reports =
            load_saved_reports(&project_folder, repository, analyzer_fingerprint, language)?;

        saved_reports.sort_by_key(|saved_report| std::cmp::Reverse(saved_report.saved_at));
        saved_reports.truncate(MAX_LISTED_REPORTS);

        Ok(saved_reports)
    }

    pub fn find(
        cache_root: &Path,
        repository: &Path,
        label: &str,
        analyzer_fingerprint: &str,
        language: UiLanguage,
    ) -> Result<Option<Self>, String> {
        let project_folder = compute_project_folder(cache_root, repository);

        if !project_folder.is_dir() {
            return Ok(None);
        }

        let saved_reports =
            load_saved_reports(&project_folder, repository, analyzer_fingerprint, language)?;

        Ok(saved_reports
            .into_iter()
            .find(|saved_report| saved_report.label == label))
    }

    pub fn into_opened(self, repository: &Path) -> OpenedReport {
        OpenedReport {
            folder: self.folder,
            title: self.title,
            repository: repository.to_path_buf(),
            change: self.change,
        }
    }
}

fn load_saved_reports(
    project_folder: &Path,
    project_repository: &Path,
    analyzer_fingerprint: &str,
    language: UiLanguage,
) -> Result<Vec<SavedReport>, String> {
    let read_failure = |error: std::io::Error| {
        language.select(
            format!("{} could not be opened: {error}", project_folder.display()),
            format!("{} 打不開：{error}", project_folder.display()),
        )
    };
    let report_entries = std::fs::read_dir(project_folder).map_err(read_failure)?;
    let mut saved_reports = Vec::new();

    for report_entry in report_entries {
        let report_folder = report_entry.map_err(read_failure)?.path();

        if let Some(saved_report) =
            describe_report(report_folder, project_repository, analyzer_fingerprint)?
        {
            saved_reports.push(saved_report);
        }
    }

    Ok(saved_reports)
}

fn describe_report(
    report_folder: PathBuf,
    repository: &Path,
    analyzer_fingerprint: &str,
) -> Result<Option<SavedReport>, String> {
    let Some(label) = report_folder
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
    else {
        return Ok(None);
    };
    let Some(source) = ReportSource::find(&report_folder)? else {
        return Ok(None);
    };

    let committed_at = git::find_commit_time(repository, &source.head_sha)?;

    Ok(Some(SavedReport {
        label,
        architecture_only: source.base_sha == source.head_sha,
        saved_at: read_saved_at(&report_folder),
        head_branch: source.request.as_ref().map(|change| change.head.clone()),
        head_sha: source.head_sha.clone(),
        committed_at,
        outdated: !source.is_current_build(analyzer_fingerprint),
        rerun: source.describe_rerun(repository),
        change: source.request,
        title: source.title,
        summary: source.summary,
        folder: report_folder,
    }))
}

fn read_saved_at(report_folder: &Path) -> u64 {
    let modified =
        std::fs::metadata(report_folder.join(SOURCE_FILE)).and_then(|metadata| metadata.modified());

    modified
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .or_else(|| SystemTime::now().duration_since(UNIX_EPOCH).ok())
        .map_or(0, |elapsed| elapsed.as_secs())
}

#[cfg(test)]
const CURRENT_FINGERPRINT: &str = "0.1.0+1111.2222";

#[cfg(test)]
fn save_report(
    cache_root: &Path,
    repository: &Path,
    label: &str,
    (base_sha, head_sha): (&str, &str),
) {
    save_report_built(cache_root, repository, label, (base_sha, head_sha), None);
}

#[cfg(test)]
fn save_report_built(
    cache_root: &Path,
    repository: &Path,
    label: &str,
    (base_sha, head_sha): (&str, &str),
    analyzer_fingerprint: Option<&str>,
) {
    let source = ReportSource {
        title: format!("title of {label}"),
        base_sha: base_sha.to_owned(),
        head_sha: head_sha.to_owned(),
        summary: None,
        digua_version: None,
        analyzer_fingerprint: analyzer_fingerprint.map(str::to_owned),
        extraction_fingerprint: None,
        request: None,
        repository: Some(repository.to_path_buf()),
    };

    save_source(cache_root, repository, label, &source);
}

#[cfg(test)]
fn save_source(cache_root: &Path, repository: &Path, label: &str, source: &ReportSource) {
    let report_folder = compute_report_folder(cache_root, repository, label);

    std::fs::create_dir_all(&report_folder).unwrap();
    std::fs::write(
        report_folder.join(crate::report_summary::VIEW_DATA_FILE),
        "{}",
    )
    .unwrap();
    source.save(&report_folder).unwrap();
}

/// 功能：最近開過的報告
/// 規則：列出專案做好的報告，沒做完的不列，只看架構的另外標
#[cfg(test)]
mod finished_reports_tests {
    use super::*;
    use crate::report_cache::compute_report_folder;

    /// 列出 `mr-7` 和 `architecture-main`，後者標成只看架構；做到一半的不列
    #[test]
    fn finished_reports_are_listed_and_architecture_ones_are_marked() {
        let cache = tempfile::tempdir().unwrap();
        let repository = Path::new("/home/me/shop");

        save_report(cache.path(), repository, "mr-7", ("aaa", "bbb"));
        save_report(
            cache.path(),
            repository,
            "architecture-main",
            ("ccc", "ccc"),
        );

        let half_done = compute_report_folder(cache.path(), repository, "half-done");

        std::fs::create_dir_all(half_done).unwrap();

        let saved_reports = SavedReport::list(
            cache.path(),
            repository,
            CURRENT_FINGERPRINT,
            UiLanguage::English,
        )
        .unwrap();
        let mut labels: Vec<(&str, bool)> = saved_reports
            .iter()
            .map(|saved_report| (saved_report.label.as_str(), saved_report.architecture_only))
            .collect();

        labels.sort_unstable();

        assert_eq!(labels, [("architecture-main", true), ("mr-7", false)]);
    }
}

/// 功能：最近開過的報告
/// 規則：報告標出 branch、commit 和 commit 的時間
#[cfg(test)]
mod commit_labels_tests {
    use super::*;

    /// 架構報告標出 `origin/develop`、它的 commit 和 commit 時間
    #[test]
    fn an_architecture_report_names_its_branch_commit_and_commit_time() {
        let cache = tempfile::tempdir().unwrap();
        let repository = tempfile::tempdir().unwrap();
        let head_sha = create_empty_commit(repository.path());
        let request = ChangeRequest {
            base: "origin/develop".to_owned(),
            head: "origin/develop".to_owned(),
            merge_request: None,
            remote_ref: None,
            architecture_only: true,
        };

        let source = ReportSource {
            title: "develop".to_owned(),
            base_sha: head_sha.clone(),
            head_sha: head_sha.clone(),
            summary: None,
            digua_version: None,
            analyzer_fingerprint: None,
            extraction_fingerprint: None,
            request: Some(request),
            repository: Some(repository.path().to_path_buf()),
        };

        save_source(
            cache.path(),
            repository.path(),
            "architecture-origin-develop",
            &source,
        );

        let saved_reports = SavedReport::list(
            cache.path(),
            repository.path(),
            CURRENT_FINGERPRINT,
            UiLanguage::English,
        )
        .unwrap();
        let described: Vec<(Option<&str>, &str, Option<u64>)> = saved_reports
            .iter()
            .map(|saved_report| {
                (
                    saved_report.head_branch.as_deref(),
                    saved_report.head_sha.as_str(),
                    saved_report.committed_at,
                )
            })
            .collect();

        assert_eq!(
            described,
            [(
                Some("origin/develop"),
                head_sha.as_str(),
                Some(1_797_002_608)
            )]
        );
    }

    fn create_empty_commit(repository: &Path) -> String {
        let commit_steps: [&[&str]; 3] = [
            &["init", "--quiet"],
            &[
                "-c",
                "user.name=digua",
                "-c",
                "user.email=digua@example.com",
                "commit",
                "--quiet",
                "--allow-empty",
                "--date=2026-12-11T15:23:28+00:00",
                "-m",
                "base",
            ],
            &["rev-parse", "HEAD"],
        ];
        let mut last_output = String::new();

        for arguments in commit_steps {
            let output = std::process::Command::new("git")
                .arg("-C")
                .arg(repository)
                .args(arguments)
                .env("GIT_COMMITTER_DATE", "2026-12-11T15:23:28+00:00")
                .output()
                .unwrap();

            last_output = String::from_utf8(output.stdout).unwrap();
        }

        last_output.trim().to_owned()
    }
}

/// 功能：最近開過的報告
/// 規則：別版 digua 做的報告標成過舊
#[cfg(test)]
mod outdated_reports_tests {
    use super::*;

    /// 同版做的不標；別版做的和沒記錄版本的都標
    #[test]
    fn only_reports_from_another_analyzer_build_are_outdated() {
        let cache = tempfile::tempdir().unwrap();
        let repository = Path::new("/home/me/shop");

        save_report_built(
            cache.path(),
            repository,
            "mr-1",
            ("aaa", "bbb"),
            Some(CURRENT_FINGERPRINT),
        );
        save_report_built(
            cache.path(),
            repository,
            "mr-2",
            ("aaa", "bbb"),
            Some("0.1.0+1111.3333"),
        );
        save_report(cache.path(), repository, "mr-3", ("aaa", "bbb"));

        let saved_reports = SavedReport::list(
            cache.path(),
            repository,
            CURRENT_FINGERPRINT,
            UiLanguage::English,
        )
        .unwrap();
        let mut outdated_by_label: Vec<(&str, bool)> = saved_reports
            .iter()
            .map(|saved_report| (saved_report.label.as_str(), saved_report.outdated))
            .collect();

        outdated_by_label.sort_unstable();

        assert_eq!(
            outdated_by_label,
            [("mr-1", false), ("mr-2", true), ("mr-3", true)]
        );
    }
}

/// 功能：最近開過的報告
/// 規則：清單上的報告可以再打開，而且只能打開清單裡有的
#[cfg(test)]
mod reopened_reports_tests {
    use super::*;

    /// `mr-7` 找得到，`../mr-7` 找不到
    #[test]
    fn only_a_listed_label_can_be_found_so_paths_cannot_escape_the_project() {
        let cache = tempfile::tempdir().unwrap();
        let repository = Path::new("/home/me/shop");

        save_report(cache.path(), repository, "mr-7", ("aaa", "bbb"));

        let found = SavedReport::find(
            cache.path(),
            repository,
            "mr-7",
            CURRENT_FINGERPRINT,
            UiLanguage::English,
        )
        .unwrap();

        assert_eq!(
            found
                .map(|saved_report| saved_report.into_opened(repository))
                .map(|opened| (opened.title, opened.repository)),
            Some(("title of mr-7".to_owned(), repository.to_path_buf()))
        );
        assert_eq!(
            SavedReport::find(
                cache.path(),
                repository,
                "../mr-7",
                CURRENT_FINGERPRINT,
                UiLanguage::English,
            )
            .unwrap(),
            None
        );
        assert_eq!(
            SavedReport::list(
                cache.path(),
                Path::new("/never/used"),
                CURRENT_FINGERPRINT,
                UiLanguage::English,
            )
            .unwrap(),
            Vec::new()
        );
    }
}
