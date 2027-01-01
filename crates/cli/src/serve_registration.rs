use std::ffi::OsString;
use std::fs::File;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

use crate::serve_record::{SERVE_STATE_VARIABLE, STATE_FILE, ServeRecord};

const BIN_FOLDER: &str = "bin";
const PLUGIN_FOLDER: &str = "claude-plugin";
const AGY_FOLDER: &str = "agy-workspace";
const EXECUTABLE_STEM: &str = "digua";
const PATH_VARIABLE: &str = "PATH";

/// 這個 `digua serve` 在使用者快取裡的登記：持有鎖、隨畫面換報告更新 `state.json`，交給終端機面板環境變數。
#[derive(Debug)]
pub struct ServeRegistration {
    folder: PathBuf,
    pid: u32,
    port: u16,
    _lock: File,
}

impl ServeRegistration {
    pub fn create(
        serve_folder: &Path,
        port: u16,
        report: Option<&Path>,
        executable: &Path,
    ) -> Result<Self, String> {
        let describe_failure = |error: std::io::Error| {
            format!("{} could not be written: {error}", serve_folder.display())
        };

        std::fs::create_dir_all(serve_folder).map_err(describe_failure)?;
        remove_dead_instances(serve_folder)?;

        let pid = std::process::id();
        let folder = serve_folder.join(pid.to_string());
        let lock = File::create(ServeRecord::lock_path(&folder)).map_err(describe_failure)?;

        lock.lock().map_err(describe_failure)?;
        remove_instance(&folder)?;
        link_executable(&folder.join(BIN_FOLDER), executable)?;

        let registration = Self {
            folder,
            pid,
            port,
            _lock: lock,
        };

        registration.publish(report)?;

        Ok(registration)
    }

    pub fn publish(&self, report: Option<&Path>) -> Result<(), String> {
        let record = ServeRecord {
            pid: self.pid,
            port: self.port,
            report: report.map(Path::to_path_buf),
        };
        let state_text = serde_json::to_string_pretty(&record)
            .map_err(|error| format!("the serve state could not be serialized: {error}"))?;

        write_atomically(&self.folder.join(STATE_FILE), &state_text)
    }

    pub fn plugin_folder(&self) -> PathBuf {
        self.folder.join(PLUGIN_FOLDER)
    }

    pub fn agy_folder(&self) -> PathBuf {
        self.folder.join(AGY_FOLDER)
    }

    pub fn list_terminal_variables(
        &self,
        search_path: Option<&OsString>,
    ) -> Vec<(String, OsString)> {
        let bin_folder = self.folder.join(BIN_FOLDER);
        let existing_paths = search_path.map(std::env::split_paths).into_iter().flatten();
        let joined_paths = std::env::join_paths(std::iter::once(bin_folder).chain(existing_paths));
        let state_path = self.folder.join(STATE_FILE).into_os_string();
        let mut variables = vec![(SERVE_STATE_VARIABLE.to_owned(), state_path)];

        if let Ok(search_paths) = joined_paths {
            variables.push((PATH_VARIABLE.to_owned(), search_paths));
        }

        variables
    }
}

fn remove_dead_instances(serve_folder: &Path) -> Result<(), String> {
    let entries = std::fs::read_dir(serve_folder)
        .map_err(|error| format!("{} could not be read: {error}", serve_folder.display()))?;

    for entry in entries.flatten() {
        let instance_folder = entry.path();
        let is_hidden = entry.file_name().to_string_lossy().starts_with('.');

        if instance_folder.is_dir() && !is_hidden && !ServeRecord::is_alive(&instance_folder) {
            remove_instance(&instance_folder)?;
            remove_file_if_present(&ServeRecord::lock_path(&instance_folder))?;
        }
    }

    Ok(())
}

fn remove_instance(instance_folder: &Path) -> Result<(), String> {
    describe_removal(instance_folder, std::fs::remove_dir_all(instance_folder))
}

fn remove_file_if_present(path: &Path) -> Result<(), String> {
    describe_removal(path, std::fs::remove_file(path))
}

fn describe_removal(path: &Path, removal: std::io::Result<()>) -> Result<(), String> {
    match removal {
        Err(error) if error.kind() != ErrorKind::NotFound => {
            Err(format!("{} could not be removed: {error}", path.display()))
        }
        _ => Ok(()),
    }
}

fn link_executable(bin_folder: &Path, executable: &Path) -> Result<(), String> {
    let describe_failure =
        |error: std::io::Error| format!("{} could not be written: {error}", bin_folder.display());

    let link = bin_folder.join(format_executable_name());

    std::fs::create_dir_all(bin_folder).map_err(describe_failure)?;

    place_executable(executable, &link).map_err(describe_failure)
}

fn format_executable_name() -> String {
    format!("{EXECUTABLE_STEM}{}", std::env::consts::EXE_SUFFIX)
}

#[cfg(unix)]
fn place_executable(executable: &Path, link: &Path) -> std::io::Result<()> {
    std::os::unix::fs::symlink(executable, link)
}

#[cfg(not(unix))]
fn place_executable(executable: &Path, link: &Path) -> std::io::Result<()> {
    std::fs::hard_link(executable, link).or_else(|_| std::fs::copy(executable, link).map(|_| ()))
}

fn write_atomically(path: &Path, text: &str) -> Result<(), String> {
    let folder = path.parent().unwrap_or(Path::new("."));
    let describe_failure =
        |error: std::io::Error| format!("{} could not be written: {error}", path.display());
    let mut staged = tempfile::NamedTempFile::new_in(folder).map_err(describe_failure)?;

    staged
        .write_all(text.as_bytes())
        .map_err(describe_failure)?;

    staged
        .persist(path)
        .map(|_| ())
        .map_err(|error| describe_failure(error.error))
}

#[cfg(test)]
fn create_executable(folder: &Path) -> PathBuf {
    let executable = folder.join("digua-under-test");

    std::fs::write(&executable, "digua").unwrap();

    executable
}

/// 功能：用指令查報告
/// 規則：digua serve 關掉後，指令就不再讀它的報告
#[cfg(test)]
mod closed_server_tests {
    use super::*;
    use crate::serve_record::LOCK_EXTENSION;

    /// 打開 `shop` 的報告後，別的指令查得到是哪一份、在哪個 port
    #[test]
    fn a_registration_is_alive_and_publishes_the_opened_report() {
        let serve_folder = tempfile::tempdir().unwrap();
        let program_folder = tempfile::tempdir().unwrap();
        let executable = create_executable(program_folder.path());
        let registration =
            ServeRegistration::create(serve_folder.path(), 5310, None, &executable).unwrap();
        let pid = std::process::id().to_string();
        let instance_folder = serve_folder.path().join(&pid);

        registration
            .publish(Some(Path::new("/reports/shop")))
            .unwrap();

        let record = ServeRecord::find_live(&instance_folder).unwrap();

        assert_eq!(record.report, Some(PathBuf::from("/reports/shop")));
        assert_eq!(record.port, 5310);
        assert_eq!(
            list_entry_names(serve_folder.path()),
            [pid.clone(), format!("{pid}{LOCK_EXTENSION}")]
        );
    }

    /// 啟動時清掉已關閉的紀錄，還在跑的留著
    #[test]
    fn starting_removes_instances_whose_serve_is_gone_but_keeps_live_ones() {
        let serve_folder = tempfile::tempdir().unwrap();
        let program_folder = tempfile::tempdir().unwrap();
        let executable = create_executable(program_folder.path());

        create_instance(serve_folder.path(), "1");

        let live_lock = create_instance(serve_folder.path(), "2");

        live_lock.lock().unwrap();
        ServeRegistration::create(serve_folder.path(), 0, None, &executable).unwrap();

        let pid = std::process::id().to_string();
        let mut expected = vec![
            "2".to_owned(),
            format!("2{LOCK_EXTENSION}"),
            pid.clone(),
            format!("{pid}{LOCK_EXTENSION}"),
        ];

        expected.sort();

        assert_eq!(list_entry_names(serve_folder.path()), expected);
    }

    fn list_entry_names(serve_folder: &Path) -> Vec<String> {
        let mut names: Vec<String> = std::fs::read_dir(serve_folder)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
            .collect();

        names.sort();

        names
    }

    fn create_instance(serve_folder: &Path, name: &str) -> File {
        let instance_folder = serve_folder.join(name);

        std::fs::create_dir_all(&instance_folder).unwrap();

        File::create(ServeRecord::lock_path(&instance_folder)).unwrap()
    }
}

/// 功能：終端機面板
/// 規則：終端機裡打 `digua`，用的就是正在跑的這一版
#[cfg(test)]
mod terminal_digua_tests {
    use super::*;

    /// 這一版 digua 排在 PATH 最前面
    #[test]
    fn the_terminal_finds_the_state_file_and_this_digua_first_on_path() {
        let serve_folder = tempfile::tempdir().unwrap();
        let program_folder = tempfile::tempdir().unwrap();
        let executable = create_executable(program_folder.path());
        let registration =
            ServeRegistration::create(serve_folder.path(), 0, None, &executable).unwrap();
        let search_path = OsString::from("/usr/bin");
        let variables = registration.list_terminal_variables(Some(&search_path));
        let instance_folder = serve_folder.path().join(std::process::id().to_string());
        let bin_folder = instance_folder.join(BIN_FOLDER);
        let expected_path =
            std::env::join_paths([bin_folder.clone(), PathBuf::from("/usr/bin")]).unwrap();

        assert_eq!(
            variables,
            [
                (
                    SERVE_STATE_VARIABLE.to_owned(),
                    instance_folder.join(STATE_FILE).into_os_string()
                ),
                (PATH_VARIABLE.to_owned(), expected_path),
            ]
        );
        assert_eq!(
            std::fs::read_to_string(bin_folder.join(format_executable_name())).unwrap(),
            "digua"
        );
    }
}
