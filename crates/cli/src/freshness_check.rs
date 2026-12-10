use std::sync::{Arc, Mutex};

use digua_core::ui_language::UiLanguage;

use crate::analysis_job::{AnalysisJob, lock_state};
use crate::branch_lag::BranchLag;
use crate::clock::read_utc_now;
use crate::git;
use crate::opened_report::OpenedReport;
use crate::report_source::ReportSource;
use crate::start_state::StartState;

const GITHUB_REMOTE_PREFIX: &str = "refs/pull/";

/// 背景跟 origin 比一次開著的報告：抓它的 branch，重算兩端的 commit，跟報告記的比。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FreshnessCheck {
    job: AnalysisJob,
    base_sha: String,
    head_sha: String,
}

impl FreshnessCheck {
    pub fn create(
        report: &OpenedReport,
        source: &ReportSource,
        language: UiLanguage,
    ) -> Option<Self> {
        let job = AnalysisJob {
            repository: report.repository.clone(),
            title: source.title.clone(),
            change: source.request.clone()?,
            force: false,
            language,
        };

        Some(Self {
            job,
            base_sha: source.base_sha.clone(),
            head_sha: source.head_sha.clone(),
        })
    }

    pub fn spawn(self, shared_state: Arc<Mutex<StartState>>, generation: u64) {
        let fetch_gate = Arc::clone(&lock_state(&shared_state).fetch_gate);

        std::thread::spawn(move || {
            let finding = self.run(&fetch_gate);
            let checked_at = read_utc_now();

            lock_state(&shared_state)
                .freshness
                .finish(generation, checked_at, finding);
        });
    }

    pub fn run(&self, fetch_gate: &Mutex<()>) -> Result<Option<BranchLag>, String> {
        let origin_url = git::find_origin_url(&self.job.repository)?;

        self.job.fetch_branches(origin_url.is_some(), fetch_gate)?;

        let (base_sha, head_sha) = self.job.resolve_change()?;

        if head_sha != self.head_sha {
            return self.count_lag(&self.job.change.head, &self.head_sha, &head_sha);
        }

        if base_sha != self.base_sha {
            return self.count_lag(&self.job.change.base, &self.base_sha, &base_sha);
        }

        Ok(None)
    }

    fn count_lag(
        &self,
        revision: &str,
        known_sha: &str,
        latest_sha: &str,
    ) -> Result<Option<BranchLag>, String> {
        let new_commits = git::count_new_commits(&self.job.repository, known_sha, latest_sha)?;

        Ok(Some(BranchLag {
            branch: self.describe_revision(revision),
            new_commits,
        }))
    }

    fn describe_revision(&self, revision: &str) -> String {
        let change = &self.job.change;

        match (&change.remote_ref, change.merge_request) {
            (Some(remote_ref), Some(number)) if revision == change.head => {
                format_merge_request_label(remote_ref, number)
            }
            _ => revision.to_owned(),
        }
    }
}

fn format_merge_request_label(remote_ref: &str, number: u64) -> String {
    if remote_ref.starts_with(GITHUB_REMOTE_PREFIX) {
        return format!("#{number}");
    }

    format!("!{number}")
}
