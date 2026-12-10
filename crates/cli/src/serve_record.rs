use std::fs::{File, TryLockError};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

pub const SERVE_STATE_VARIABLE: &str = "DIGUA_SERVE_STATE";
pub const STATE_FILE: &str = "state.json";
pub const LOCK_FILE: &str = "lock";

/// 一個開著的 `digua serve` 登記在使用者快取裡的狀態：哪個 process、聽哪個 port、畫面開著哪份報告。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ServeRecord {
    pub pid: u32,
    pub port: u16,
    pub report: Option<PathBuf>,
}

impl ServeRecord {
    pub fn is_alive(instance_folder: &Path) -> bool {
        let lock_path = instance_folder.join(LOCK_FILE);
        let lock_file = match File::open(&lock_path) {
            Ok(opened) => opened,
            Err(error) => return error.kind() != ErrorKind::NotFound,
        };

        match lock_file.try_lock_shared() {
            Ok(()) => false,
            Err(TryLockError::WouldBlock | TryLockError::Error(_)) => true,
        }
    }

    pub fn find_live(instance_folder: &Path) -> Option<Self> {
        if !Self::is_alive(instance_folder) {
            return None;
        }

        let state_text = std::fs::read_to_string(instance_folder.join(STATE_FILE)).ok()?;

        serde_json::from_str(&state_text).ok()
    }

    pub fn describe_address(&self) -> String {
        format!("http://127.0.0.1:{}/", self.port)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write_state(instance_folder: &Path, record: &ServeRecord) {
        std::fs::write(
            instance_folder.join(STATE_FILE),
            serde_json::to_string(record).unwrap(),
        )
        .unwrap();
    }

    fn create_record() -> ServeRecord {
        ServeRecord {
            pid: 42,
            port: 5310,
            report: Some(PathBuf::from("/reports/shop")),
        }
    }

    #[test]
    fn a_held_lock_means_the_serve_is_alive() {
        let instance = tempfile::tempdir().unwrap();
        let lock_file = File::create(instance.path().join(LOCK_FILE)).unwrap();

        lock_file.lock().unwrap();
        write_state(instance.path(), &create_record());

        assert_eq!(
            ServeRecord::find_live(instance.path()),
            Some(create_record())
        );
    }

    #[test]
    fn a_lock_nobody_holds_means_the_serve_is_gone() {
        let instance = tempfile::tempdir().unwrap();

        File::create(instance.path().join(LOCK_FILE)).unwrap();
        write_state(instance.path(), &create_record());

        assert_eq!(ServeRecord::find_live(instance.path()), None);
    }

    #[test]
    fn a_missing_lock_means_the_serve_is_gone() {
        let instance = tempfile::tempdir().unwrap();

        write_state(instance.path(), &create_record());

        assert!(!ServeRecord::is_alive(instance.path()));
    }
}
