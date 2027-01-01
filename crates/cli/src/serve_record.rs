use std::fs::{File, TryLockError};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

pub const SERVE_STATE_VARIABLE: &str = "DIGUA_SERVE_STATE";
pub const STATE_FILE: &str = "state.json";
pub const LOCK_EXTENSION: &str = ".lock";

/// 一個開著的 `digua serve` 登記在使用者快取裡的狀態：哪個 process、聽哪個 port、畫面開著哪份報告。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ServeRecord {
    pub pid: u32,
    pub port: u16,
    pub report: Option<PathBuf>,
}

impl ServeRecord {
    pub fn is_alive(instance_folder: &Path) -> bool {
        let lock_path = Self::lock_path(instance_folder);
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

    pub fn lock_path(instance_folder: &Path) -> PathBuf {
        let mut lock_name = instance_folder.as_os_str().to_owned();

        lock_name.push(LOCK_EXTENSION);

        PathBuf::from(lock_name)
    }

    pub fn describe_address(&self) -> String {
        format!("http://127.0.0.1:{}/", self.port)
    }
}

/// 功能：用指令查報告
/// 規則：digua serve 關掉後，指令就不再讀它的報告
#[cfg(test)]
mod closed_server_tests {
    use super::*;

    /// digua serve 還在跑，就讀得到它開著哪份報告
    #[test]
    fn a_held_lock_means_the_serve_is_alive() {
        let serve_folder = tempfile::tempdir().unwrap();
        let instance = create_instance(serve_folder.path());
        let lock_file = File::create(ServeRecord::lock_path(&instance)).unwrap();

        lock_file.lock().unwrap();
        write_state(&instance, &create_record());

        assert_eq!(ServeRecord::find_live(&instance), Some(create_record()));
    }

    /// 程式已經結束、只留下紀錄檔，當成已關掉
    #[test]
    fn a_lock_nobody_holds_means_the_serve_is_gone() {
        let serve_folder = tempfile::tempdir().unwrap();
        let instance = create_instance(serve_folder.path());

        File::create(ServeRecord::lock_path(&instance)).unwrap();
        write_state(&instance, &create_record());

        assert_eq!(ServeRecord::find_live(&instance), None);
    }

    /// 紀錄檔不完整，也當成已關掉
    #[test]
    fn a_missing_lock_means_the_serve_is_gone() {
        let serve_folder = tempfile::tempdir().unwrap();
        let instance = create_instance(serve_folder.path());

        write_state(&instance, &create_record());

        assert!(!ServeRecord::is_alive(&instance));
    }

    fn write_state(instance_folder: &Path, record: &ServeRecord) {
        std::fs::write(
            instance_folder.join(STATE_FILE),
            serde_json::to_string(record).unwrap(),
        )
        .unwrap();
    }

    fn create_instance(serve_folder: &Path) -> PathBuf {
        let instance_folder = serve_folder.join("42");

        std::fs::create_dir_all(&instance_folder).unwrap();

        instance_folder
    }

    fn create_record() -> ServeRecord {
        ServeRecord {
            pid: 42,
            port: 5310,
            report: Some(PathBuf::from("/reports/shop")),
        }
    }
}
