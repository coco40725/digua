use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde_json::{Value, json};

use crate::branch_lag::BranchLag;

const FIRST_RETRY_DELAY: Duration = Duration::from_secs(15);
const LONGEST_RETRY_DOUBLING: u32 = 16;

/// 開著的報告跟 origin 比的結果：還沒比、沒有新 commit、哪個 branch 多了幾個，或比不了的原因和連續失敗幾次。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct FreshnessStatus {
    pub generation: u64,
    pub checking: bool,
    pub started_at: Option<Instant>,
    pub checked_at: Option<String>,
    pub finding: Option<Result<Option<BranchLag>, String>>,
    pub failures: u32,
}

impl FreshnessStatus {
    pub fn restart(&self) -> Self {
        Self {
            generation: self.generation.wrapping_add(1),
            ..Self::default()
        }
    }

    pub fn is_due(&self, now: Instant, interval: Duration) -> bool {
        !self.checking && self.compute_wait(now, interval).is_zero()
    }

    pub fn compute_wait(&self, now: Instant, interval: Duration) -> Duration {
        let Some(started) = self.started_at else {
            return Duration::ZERO;
        };
        let elapsed = now.saturating_duration_since(started);

        self.compute_delay(interval).saturating_sub(elapsed)
    }

    fn compute_delay(&self, interval: Duration) -> Duration {
        if self.failures == 0 {
            return interval;
        }

        let doublings = (self.failures - 1).min(LONGEST_RETRY_DOUBLING);
        let retry_delay = FIRST_RETRY_DELAY.saturating_mul(1 << doublings);

        retry_delay.min(interval)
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

        self.failures = match &finding {
            Ok(_) => 0,
            Err(_) => self.failures.saturating_add(1),
        };
        self.checking = false;
        self.checked_at = Some(checked_at);
        self.finding = Some(finding);
    }

    pub fn to_json(&self, now: Instant, interval: Option<Duration>) -> Value {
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
            "failures": self.failures,
            "retry_in_seconds": self.compute_retry_seconds(now, interval),
        })
    }

    fn compute_retry_seconds(&self, now: Instant, interval: Option<Duration>) -> Option<u64> {
        let retry_interval = interval.filter(|_| self.failures > 0 && !self.checking)?;
        let wait = self.compute_wait(now, retry_interval);

        Some(wait.as_secs() + u64::from(wait.subsec_nanos() > 0))
    }
}

pub fn lock_freshness(shared_status: &Mutex<FreshnessStatus>) -> MutexGuard<'_, FreshnessStatus> {
    shared_status.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
const INTERVAL: Duration = Duration::from_secs(300);

/// 功能：跟 origin 比對
/// 規則：開著的報告會說 origin 上的 branch 或 MR 多了幾個 commit，不動本機 branch
#[cfg(test)]
mod new_commits_tests {
    use super::*;

    /// 有新 commit 時說出是 `origin/develop` 多了 3 個；離線時說不確定，並附原因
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

        let now = Instant::now();
        let behind_json = behind.to_json(now, Some(INTERVAL));
        let failed_json = failed.to_json(now, Some(INTERVAL));

        assert_eq!(behind_json["state"], "behind");
        assert_eq!(behind_json["branch"], "origin/develop");
        assert_eq!(behind_json["new_commits"], 3);
        assert_eq!(failed_json["state"], "unknown");
        assert_eq!(failed_json["error"], "offline");
        assert_eq!(
            FreshnessStatus::default().to_json(now, None)["state"],
            "unknown"
        );
    }

    /// 比對到一半換了報告，舊報告的結果就丟掉
    #[test]
    fn a_result_for_a_report_that_was_replaced_is_dropped() {
        let mut status = FreshnessStatus::default();
        let generation = status.start(Instant::now());
        let mut reopened = status.restart();

        reopened.finish(generation, "t".to_owned(), Ok(None));

        assert_eq!(reopened.finding, None);
        assert!(reopened.is_due(Instant::now(), INTERVAL));
    }
}

/// 功能：跟 origin 比對
/// 規則：照設定的間隔比對，設成 0 就不比
#[cfg(test)]
mod check_interval_tests {
    use super::*;

    /// 打開後先比一次，之後每 5 分鐘一次；上一次還沒比完就不會再開始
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
}

/// 功能：跟 origin 比對
/// 規則：比對失敗時顯示原因並提早重試，間隔逐次加倍，最長到平常的間隔
#[cfg(test)]
mod failed_checks_tests {
    use super::*;

    /// 連續失敗時，依序等 15、30、60、120、240、300 秒
    #[test]
    fn failures_retry_sooner_and_back_off_until_the_interval() {
        let started = Instant::now();
        let mut status = FreshnessStatus::default();
        let mut waits = Vec::new();

        for _ in 0..6 {
            let generation = status.start(started);

            status.finish(generation, "t".to_owned(), Err("offline".to_owned()));
            waits.push(status.compute_wait(started, INTERVAL).as_secs());
        }

        assert_eq!(waits, [15, 30, 60, 120, 240, 300]);
        assert!(!status.is_due(started + Duration::from_secs(299), INTERVAL));
        assert!(status.is_due(started + INTERVAL, INTERVAL));
    }

    /// 成功一次就回到平常的間隔
    #[test]
    fn a_success_after_failures_goes_back_to_the_interval() {
        let started = Instant::now();
        let mut status = FreshnessStatus::default();
        let failed = status.start(started);

        status.finish(failed, "t".to_owned(), Err("offline".to_owned()));

        assert!(status.is_due(started + FIRST_RETRY_DELAY, INTERVAL));

        let recovered = status.start(started);

        status.finish(recovered, "t".to_owned(), Ok(None));

        assert_eq!(status.failures, 0);
        assert!(!status.is_due(started + FIRST_RETRY_DELAY, INTERVAL));
    }

    /// 失敗後說 15 秒後再試；沒失敗或關掉比對時不顯示
    #[test]
    fn the_json_says_when_a_failed_check_will_be_retried() {
        let started = Instant::now();
        let mut status = FreshnessStatus::default();
        let generation = status.start(started);
        let fresh_json = status.to_json(started, Some(INTERVAL));

        status.finish(generation, "t".to_owned(), Err("offline".to_owned()));

        let failed_json = status.to_json(started + Duration::from_millis(500), Some(INTERVAL));
        let off_json = status.to_json(started, None);

        assert_eq!(fresh_json["retry_in_seconds"], Value::Null);
        assert_eq!(failed_json["failures"], 1);
        assert_eq!(failed_json["retry_in_seconds"], 15);
        assert_eq!(off_json["retry_in_seconds"], Value::Null);
    }
}
