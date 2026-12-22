use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, TryLockError};
use std::time::Duration;

use digua_core::ui_language::UiLanguage;
use serde::Deserialize;

use crate::analysis_progress::AnalysisProgress;
use crate::analysis_stage::AnalysisStage;
use crate::analysis_status::AnalysisStatus;
use crate::analyze_arguments::{AnalyzeArguments, run_analyze};
use crate::analyzer_fingerprint::AnalyzerFingerprint;
use crate::cancel_signal::CancelSignal;
use crate::change_request::ChangeRequest;
use crate::extractor_paths::ExtractorPaths;
use crate::forge_remote::ForgeRemote;
use crate::git;
use crate::merge_request_link::compute_local_ref;
use crate::opened_report::OpenedReport;
use crate::report_cache::{
    compute_project_folder, compute_report_folder, format_architecture_label, format_change_label,
    list_fetched_branches,
};
use crate::report_source::{DIGUA_VERSION, ReportSource};
use crate::report_summary::ReportSummary;
use crate::saved_snapshots::SavedSnapshots;
use crate::start_state::StartState;

const FETCH_GATE_POLL: Duration = Duration::from_millis(50);

/// 起始頁送來的一次分析：repo、標題、比哪一段變更；`force` 時不管快取一定重跑。
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct AnalysisJob {
    pub repository: PathBuf,
    pub title: String,
    #[serde(flatten)]
    pub change: ChangeRequest,
    #[serde(default)]
    pub force: bool,
    #[serde(skip)]
    pub language: UiLanguage,
}

impl AnalysisJob {
    pub fn start(
        self,
        shared_state: &Arc<Mutex<StartState>>,
        cache_root: PathBuf,
        fingerprint: AnalyzerFingerprint,
        language: UiLanguage,
    ) -> Result<(), String> {
        let job = Self { language, ..self };
        let mut state = lock_state(shared_state);

        if state.analysis.is_running() {
            return Err(language.select(
                "Another analysis is still running; wait for it to finish first".to_owned(),
                "另一個分析還在跑，等它跑完再選".to_owned(),
            ));
        }

        let cancel_signal = CancelSignal::default();

        state.analysis = AnalysisStatus::Running {
            title: job.title.clone(),
            progress: AnalysisStage::Fetch.into(),
            architecture_only: job.change.architecture_only,
            cancel_signal: cancel_signal.clone(),
        };
        let fetch_gate = Arc::clone(&state.fetch_gate);

        drop(state);

        let job_state = Arc::clone(shared_state);

        std::thread::spawn(move || {
            let report_progress = |progress: AnalysisProgress| mark_progress(&job_state, progress);
            let outcome = job.run(
                &cache_root,
                &fingerprint,
                &fetch_gate,
                (&cancel_signal, &report_progress),
            );

            finish_job(&job_state, (job.title, job.repository, job.change), outcome);
        });

        Ok(())
    }

    fn run(
        &self,
        cache_root: &Path,
        fingerprint: &AnalyzerFingerprint,
        fetch_gate: &Mutex<()>,
        (cancel_signal, report_progress): (&CancelSignal, &dyn Fn(AnalysisProgress)),
    ) -> Result<(PathBuf, bool), String> {
        let origin_url = git::find_origin_url(&self.repository)?;

        self.fetch_branches(origin_url.is_some(), fetch_gate, cancel_signal)?;
        report_progress(AnalysisStage::Resolve.into());

        let (base_sha, head_sha) = self.resolve_change()?;
        let report_folder = self.compute_report_folder(cache_root);
        let analyzer_fingerprint = fingerprint.compute();
        let reusable_source = self.find_reusable_source(
            &report_folder,
            (&base_sha, &head_sha),
            &analyzer_fingerprint,
        )?;

        cancel_signal.ensure_active()?;

        if let Some(source) = reusable_source {
            save_missing_summary(source, &report_folder)?;

            return Ok((report_folder, true));
        }

        self.analyze_change(
            (cache_root, &report_folder),
            (base_sha, head_sha),
            (fingerprint, analyzer_fingerprint),
            origin_url.as_deref(),
            (cancel_signal, report_progress),
        )?;

        Ok((report_folder, false))
    }

    fn analyze_change(
        &self,
        (cache_root, report_folder): (&Path, &Path),
        (base_sha, head_sha): (String, String),
        (fingerprint, analyzer_fingerprint): (&AnalyzerFingerprint, String),
        origin_url: Option<&str>,
        (cancel_signal, report_progress): (&CancelSignal, &dyn Fn(AnalysisProgress)),
    ) -> Result<(), String> {
        let extraction_fingerprint = fingerprint.compute_extraction();
        let saved_snapshots = self.list_saved_snapshots(cache_root, &extraction_fingerprint);

        let arguments = self.create_arguments(
            report_folder,
            (&base_sha, &head_sha),
            &fingerprint.extractors,
            origin_url,
        );

        run_analyze(
            (&arguments, &saved_snapshots),
            (self.language, cancel_signal),
            report_progress,
        )?;

        self.save_source(
            report_folder,
            (base_sha, head_sha),
            (analyzer_fingerprint, extraction_fingerprint),
        )
    }

    fn list_saved_snapshots(
        &self,
        cache_root: &Path,
        extraction_fingerprint: &str,
    ) -> SavedSnapshots {
        if self.force {
            return SavedSnapshots::default();
        }

        let project_folder = compute_project_folder(cache_root, &self.repository);

        SavedSnapshots::list(&project_folder, extraction_fingerprint)
    }

    fn find_reusable_source(
        &self,
        report_folder: &Path,
        (base_sha, head_sha): (&str, &str),
        analyzer_fingerprint: &str,
    ) -> Result<Option<ReportSource>, String> {
        if self.force {
            return Ok(None);
        }

        let existing_source = ReportSource::find(report_folder)?;

        Ok(existing_source
            .filter(|known| known.is_reusable(base_sha, head_sha, analyzer_fingerprint)))
    }

    fn compute_report_folder(&self, cache_root: &Path) -> PathBuf {
        let change_label = self.compute_change_label();

        compute_report_folder(cache_root, &self.repository, &change_label)
    }

    fn compute_change_label(&self) -> String {
        if self.change.architecture_only {
            return format_architecture_label(&self.change.head);
        }

        format_change_label(self.change.merge_request, &self.change.head)
    }

    fn create_arguments(
        &self,
        report_folder: &Path,
        (base_sha, head_sha): (&str, &str),
        extractors: &ExtractorPaths,
        origin_url: Option<&str>,
    ) -> AnalyzeArguments {
        let source_url = origin_url
            .map(ForgeRemote::parse)
            .and_then(|forge| forge.source_url_template());

        AnalyzeArguments {
            repo: self.repository.clone(),
            base: base_sha.to_owned(),
            head: head_sha.to_owned(),
            csharp_extractor: extractors.csharp.clone(),
            typescript_extractor: extractors.typescript.clone(),
            out: report_folder.to_path_buf(),
            schema_dump: None,
            source_url,
        }
    }

    pub fn fetch_branches(
        &self,
        has_origin: bool,
        fetch_gate: &Mutex<()>,
        cancel_signal: &CancelSignal,
    ) -> Result<(), String> {
        let _fetching = wait_fetch_turn(fetch_gate, cancel_signal)?;
        let branch_names = list_fetched_branches(&[&self.change.base, &self.change.head]);

        if has_origin && !branch_names.is_empty() {
            git::fetch_branches(&self.repository, &branch_names, cancel_signal)
                .map_err(|detail| self.describe_fetch_failure(&detail))?;
        }

        match &self.change.remote_ref {
            Some(remote_ref) => self.fetch_merge_request(remote_ref, cancel_signal),
            None => Ok(()),
        }
    }

    fn describe_fetch_failure(&self, detail: &str) -> String {
        self.language.select(
            format!("Fetching branches from origin failed. git said: {detail}"),
            format!("從 origin 抓 branch 失敗。git 的訊息：{detail}"),
        )
    }

    fn fetch_merge_request(
        &self,
        remote_ref: &str,
        cancel_signal: &CancelSignal,
    ) -> Result<(), String> {
        let local_ref = compute_local_ref(remote_ref)
            .filter(|local_ref| *local_ref == self.change.head)
            .ok_or_else(|| {
                self.language.select(
                    format!(
                        "{remote_ref} is not a merge request ref, or it does not match head {}",
                        self.change.head
                    ),
                    format!(
                        "{remote_ref} 不是 MR 的 ref，或跟 head {} 對不上",
                        self.change.head
                    ),
                )
            })?;

        git::fetch_merge_request(&self.repository, remote_ref, &local_ref, cancel_signal).map_err(|detail| {
            self.language.select(
                format!("Fetching {remote_ref} from origin failed; the MR number may be wrong. git said: {detail}"),
                format!("從 origin 抓 {remote_ref} 失敗，MR 編號可能不對。git 的訊息：{detail}"),
            )
        })
    }

    pub fn resolve_change(&self) -> Result<(String, String), String> {
        let head_sha = self.resolve_revision(&self.change.head)?;

        if self.change.architecture_only {
            return Ok((head_sha.clone(), head_sha));
        }

        self.resolve_revision(&self.change.base)?;

        let base_sha = self.find_change_start(&self.change.base, &head_sha)?;

        if base_sha != head_sha {
            return Ok((base_sha, head_sha));
        }

        let merged_base_sha = self.find_merged_change_start(&head_sha)?;

        Ok((merged_base_sha, head_sha))
    }

    fn find_change_start(&self, base: &str, head_sha: &str) -> Result<String, String> {
        git::find_merge_base(&self.repository, base, head_sha).map_err(|detail| {
            self.language.select(
                format!(
                    "{base} and {} have no common starting point (merge base). git said: {detail}",
                    self.change.head
                ),
                format!(
                    "{base} 和 {} 找不到共同的起點（merge base）。git 的訊息：{detail}",
                    self.change.head
                ),
            )
        })
    }

    fn find_merged_change_start(&self, head_sha: &str) -> Result<String, String> {
        let merging_commit = git::find_merging_commit(&self.repository, head_sha, &self.change.base)?
            .ok_or_else(|| {
                self.language.select(
                    format!(
                        "{} is already in {} and no merge commit brings it in (perhaps it was rebased and fast-forwarded). Under \"Pick branches\", set base to the commit before this MR started",
                        self.change.head, self.change.base
                    ),
                    format!(
                        "{} 已經在 {} 裡，而且找不到把它合進去的 merge commit（可能是 rebase 後 fast-forward 合併）。請在「自己挑 branch」的 base 填這個 MR 開始前的 commit",
                        self.change.head, self.change.base
                    ),
                )
            })?;
        let before_merge = format!("{merging_commit}^1");

        self.find_change_start(&before_merge, head_sha)
    }

    fn resolve_revision(&self, revision: &str) -> Result<String, String> {
        git::resolve_commit(&self.repository, revision).map_err(|_| {
            self.language.select(
                format!(
                    "{revision} is not in the repository; check the branch name or commit for typos"
                ),
                format!("repo 裡找不到 {revision}，請確認 branch 名稱或 commit 有沒有打錯"),
            )
        })
    }

    fn save_source(
        &self,
        report_folder: &Path,
        (base_sha, head_sha): (String, String),
        (analyzer_fingerprint, extraction_fingerprint): (String, String),
    ) -> Result<(), String> {
        let summary = ReportSummary::load(report_folder)?;
        let source = ReportSource {
            title: self.title.clone(),
            base_sha,
            head_sha,
            summary: Some(summary),
            digua_version: Some(DIGUA_VERSION.to_owned()),
            analyzer_fingerprint: Some(analyzer_fingerprint),
            extraction_fingerprint: Some(extraction_fingerprint),
            request: Some(self.change.clone()),
            repository: Some(self.repository.clone()),
        };

        source.save(report_folder)
    }
}

fn save_missing_summary(source: ReportSource, report_folder: &Path) -> Result<(), String> {
    if source.summary.is_some() {
        return Ok(());
    }

    let summary = ReportSummary::load(report_folder)?;
    let filled = ReportSource {
        summary: Some(summary),
        ..source
    };

    filled.save(report_folder)
}

fn wait_fetch_turn<'gate>(
    fetch_gate: &'gate Mutex<()>,
    cancel_signal: &CancelSignal,
) -> Result<MutexGuard<'gate, ()>, String> {
    loop {
        cancel_signal.ensure_active()?;

        match fetch_gate.try_lock() {
            Ok(turn) => return Ok(turn),
            Err(TryLockError::Poisoned(poisoned)) => return Ok(poisoned.into_inner()),
            Err(TryLockError::WouldBlock) => std::thread::sleep(FETCH_GATE_POLL),
        }
    }
}

pub fn lock_state(shared_state: &Mutex<StartState>) -> MutexGuard<'_, StartState> {
    shared_state.lock().unwrap_or_else(PoisonError::into_inner)
}

fn mark_progress(shared_state: &Mutex<StartState>, next_progress: AnalysisProgress) {
    let mut start_state = lock_state(shared_state);

    if let AnalysisStatus::Running {
        title,
        architecture_only,
        cancel_signal,
        ..
    } = &start_state.analysis
    {
        start_state.analysis = AnalysisStatus::Running {
            title: title.clone(),
            progress: next_progress,
            architecture_only: *architecture_only,
            cancel_signal: cancel_signal.clone(),
        };
    }
}

fn finish_job(
    shared_state: &Mutex<StartState>,
    (title, repository, change): (String, PathBuf, ChangeRequest),
    outcome: Result<(PathBuf, bool), String>,
) {
    let mut state = lock_state(shared_state);

    match outcome {
        Ok((folder, reused)) => {
            state.open_report(OpenedReport {
                folder,
                title: title.clone(),
                repository,
                change: Some(change),
            });
            state.analysis = AnalysisStatus::Finished { title, reused };
        }
        Err(_) if state.analysis.is_canceling() => {
            state.analysis = AnalysisStatus::Canceled { title };
        }
        Err(message) => state.analysis = AnalysisStatus::Failed { title, message },
    }
}
