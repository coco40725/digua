use std::time::{Duration, Instant};

use serde_json::{Value, json};

use crate::branch_lag::BranchLag;

/// 開著的報告跟 origin 比的結果：還沒比、沒有新 commit、哪個 branch 多了幾個，或比不了的原因。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct FreshnessStatus {
    pub generation: u64,
    pub checking: bool,
    pub started_at: Option<Instant>,
    pub checked_at: Option<String>,
    pub finding: Option<Result<Option<BranchLag>, String>>,
}

impl FreshnessStatus {
    pub fn restart(&self) -> Self {
        Self {
            generation: self.generation.wrapping_add(1),
            ..Self::default()
        }
    }

    pub fn is_due(&self, now: Instant, interval: Duration) -> bool {
        !self.checking
            && self
                .started_at
                .is_none_or(|started| now.saturating_duration_since(started) >= interval)
    }

    pub fn start(&mut self, now: Instant) -> u64 {
        self.checking = true;
        self.started_at = Some(now);

        self.generation
    }

    pub fn finish(
        &mut self,
        generation: u64,
        checked_at: String,
        finding: Result<Option<BranchLag>, String>,
    ) {
        if generation != self.generation {
            return;
        }

        self.checking = false;
        self.checked_at = Some(checked_at);
        self.finding = Some(finding);
    }

    pub fn to_json(&self) -> Value {
        let (state, lag, error) = match &self.finding {
            Some(Ok(None)) => ("fresh", None, None),
            Some(Ok(Some(lag))) => ("behind", Some(lag), None),
            Some(Err(message)) => ("unknown", None, Some(message.as_str())),
            None => ("unknown", None, None),
        };

        json!({
            "state": state,
            "checking": self.checking,
            "branch": lag.map(|found| found.branch.as_str()),
            "new_commits": lag.map_or(0, |found| found.new_commits),
            "checked_at": self.checked_at,
            "error": error,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const INTERVAL: Duration = Duration::from_secs(300);

    #[test]
    fn a_check_is_due_first_then_only_after_the_interval_and_never_while_one_runs() {
        let started = Instant::now();
        let mut status = FreshnessStatus::default();

        assert!(status.is_due(started, INTERVAL));

        let generation = status.start(started);

        assert!(!status.is_due(started + INTERVAL, INTERVAL));

        status.finish(generation, "t".to_owned(), Ok(None));

        assert!(!status.is_due(started + Duration::from_secs(299), INTERVAL));
        assert!(status.is_due(started + INTERVAL, INTERVAL));
    }

    #[test]
    fn a_result_for_a_report_that_was_replaced_is_dropped() {
        let mut status = FreshnessStatus::default();
        let generation = status.start(Instant::now());
        let mut reopened = status.restart();

        reopened.finish(generation, "t".to_owned(), Ok(None));

        assert_eq!(reopened.finding, None);
        assert!(reopened.is_due(Instant::now(), INTERVAL));
    }

    #[test]
    fn the_json_names_the_lagging_branch_or_the_reason_it_is_unknown() {
        let behind = FreshnessStatus {
            finding: Some(Ok(Some(BranchLag {
                branch: "origin/develop".to_owned(),
                new_commits: 3,
            }))),
            ..FreshnessStatus::default()
        };
        let failed = FreshnessStatus {
            finding: Some(Err("offline".to_owned())),
            ..FreshnessStatus::default()
        };

        assert_eq!(behind.to_json()["state"], "behind");
        assert_eq!(behind.to_json()["branch"], "origin/develop");
        assert_eq!(behind.to_json()["new_commits"], 3);
        assert_eq!(failed.to_json()["state"], "unknown");
        assert_eq!(failed.to_json()["error"], "offline");
        assert_eq!(FreshnessStatus::default().to_json()["state"], "unknown");
    }
}
