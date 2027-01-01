use std::io::Read;
use std::process::{Child, Command, ExitStatus};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use crate::process_tree::stop_process_tree;

const CANCELED: &str = "the analysis was canceled";

/// 一次分析的取消開關：記住有沒有被取消，以及現在正在跑的外部程式。
#[derive(Debug, Clone, Default)]
pub struct CancelSignal {
    state: Arc<Mutex<CancelState>>,
}

#[derive(Debug, Default)]
struct CancelState {
    is_canceled: bool,
    running_process_id: Option<u32>,
}

impl CancelSignal {
    pub fn cancel(&self) {
        let mut state = self.lock();

        state.is_canceled = true;

        if let Some(process_id) = state.running_process_id {
            stop_process_tree(process_id);
        }
    }

    pub fn is_canceled(&self) -> bool {
        self.lock().is_canceled
    }

    pub fn ensure_active(&self) -> Result<(), String> {
        if self.is_canceled() {
            return Err(CANCELED.to_owned());
        }

        Ok(())
    }

    /// 啟動外部程式並記住它；已經取消就不啟動。
    pub fn spawn(&self, command: &mut Command) -> std::io::Result<Child> {
        let mut state = self.lock();

        if state.is_canceled {
            return Err(std::io::Error::other(CANCELED));
        }

        let child = command.spawn()?;

        state.running_process_id = Some(child.id());

        Ok(child)
    }

    /// 忘掉正在跑的程式；要在回收它之前呼叫，它的 process id 才不會已經換人用。
    pub fn finish_process(&self) {
        self.lock().running_process_id = None;
    }

    /// 讀完程式的輸出再回收它，交出結束狀態和讀到的內容。
    pub fn wait_output(
        &self,
        mut child: Child,
        mut child_output: impl Read,
    ) -> std::io::Result<(ExitStatus, Vec<u8>)> {
        let mut output_bytes = Vec::new();
        let read_outcome = child_output.read_to_end(&mut output_bytes);

        self.finish_process();

        let status = child.wait()?;

        read_outcome?;

        Ok((status, output_bytes))
    }

    fn lock(&self) -> MutexGuard<'_, CancelState> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// 功能：執行和取消分析
/// 規則：取消分析會停掉它開的所有程式，之後可以再開始新的分析
#[cfg(test)]
mod cancelled_analysis_tests {
    use super::*;

    /// 取消之後不再啟動新的程式
    #[test]
    fn a_canceled_signal_starts_no_new_process() {
        let signal = CancelSignal::default();
        let marker_folder = tempfile::tempdir().unwrap();
        let marker = marker_folder.path().join("started");

        signal.cancel();

        let refused = signal.spawn(Command::new("git").arg("init").arg(&marker));

        assert!(refused.is_err());
        assert!(!marker.exists());
    }
}
