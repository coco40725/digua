use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::{Value, json};

use crate::clock::read_utc_now;
use crate::freshness_check::FreshnessCheck;
use crate::freshness_status::{FreshnessStatus, lock_freshness};

/// 開著的報告跟 origin 比對的排程：多久比一次、目前的結果、跟分析共用的 fetch 鎖。
#[derive(Debug, Clone)]
pub struct FreshnessWatch {
    pub status: Arc<Mutex<FreshnessStatus>>,
    pub fetch_gate: Arc<Mutex<()>>,
    pub interval: Option<Duration>,
}

impl FreshnessWatch {
    pub fn new(
        status: Arc<Mutex<FreshnessStatus>>,
        fetch_gate: Arc<Mutex<()>>,
        interval: Option<Duration>,
    ) -> Self {
        Self {
            status,
            fetch_gate,
            interval,
        }
    }

    pub fn start_due_check(&self, check: FreshnessCheck) {
        let Some(interval) = self.interval else {
            return;
        };
        let now = Instant::now();
        let mut status = lock_freshness(&self.status);

        if !status.is_due(now, interval) {
            return;
        }

        let generation = status.start(now);
        let shared_status = Arc::clone(&self.status);
        let fetch_gate = Arc::clone(&self.fetch_gate);

        drop(status);
        std::thread::spawn(move || {
            let finding = check.run(&fetch_gate);
            let checked_at = read_utc_now();

            lock_freshness(&shared_status).finish(generation, checked_at, finding);
        });
    }

    pub fn describe(&self) -> Value {
        let status = lock_freshness(&self.status).clone();
        let mut body = status.to_json(Instant::now(), self.interval);

        body["enabled"] = json!(self.interval.is_some());
        body["interval_seconds"] = json!(self.interval.map(|interval| interval.as_secs()));

        body
    }
}
