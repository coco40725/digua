use std::ffi::OsString;
use std::fs::File;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

use crate::serve_record::{LOCK_FILE, SERVE_STATE_VARIABLE, STATE_FILE, ServeRecord};

const STAGING_PREFIX: &str = ".starting-";
const BIN_FOLDER: &str = "bin";
const PLUGIN_FOLDER: &str = "claude-plugin";
const EXECUTABLE_NAME: &str = "digua";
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

        let staging = tempfile::Builder::new()
            .prefix(STAGING_PREFIX)
            .tempdir_in(serve_folder)
            .map_err(describe_failure)?;
        let lock = File::create(staging.path().join(LOCK_FILE)).map_err(describe_failure)?;

        lock.lock().map_err(describe_failure)?;
        link_executable(&staging.path().join(BIN_FOLDER), executable)?;

        let pid = std::process::id();
        let folder = serve_folder.join(pid.to_string());

        remove_instance(&folder)?;
        std::fs::rename(staging.keep(), &folder).map_err(describe_failure)?;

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
        let is_staging = entry.file_name().to_string_lossy().starts_with('.');

        if instance_folder.is_dir() && !is_staging && !ServeRecord::is_alive(&instance_folder) {
            remove_instance(&instance_folder)?;
        }
    }

    Ok(())
}

fn remove_instance(instance_folder: &Path) -> Result<(), String> {
    match std::fs::remove_dir_all(instance_folder) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(format!(
            "{} could not be removed: {error}",
            instance_folder.display()
        )),
        _ => Ok(()),
    }
}

fn link_executable(bin_folder: &Path, executable: &Path) -> Result<(), String> {
    let describe_failure =
        |error: std::io::Error| format!("{} could not be written: {error}", bin_folder.display());

    std::fs::create_dir_all(bin_folder).map_err(describe_failure)?;

    std::os::unix::fs::symlink(executable, bin_folder.join(EXECUTABLE_NAME))
        .map_err(describe_failure)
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
mod tests {
    use super::*;

    fn list_instance_names(serve_folder: &Path) -> Vec<String> {
        let mut names: Vec<String> = std::fs::read_dir(serve_folder)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
            .collect();

        names.sort();

        names
    }

    #[test]
    fn a_registration_is_alive_and_publishes_the_opened_report() {
        let serve_folder = tempfile::tempdir().unwrap();
        let registration =
            ServeRegistration::create(serve_folder.path(), 5310, None, Path::new("/bin/true"))
                .unwrap();
        let instance_folder = serve_folder.path().join(std::process::id().to_string());

        registration
            .publish(Some(Path::new("/reports/shop")))
            .unwrap();

        let record = ServeRecord::find_live(&instance_folder).unwrap();

        assert_eq!(record.report, Some(PathBuf::from("/reports/shop")));
        assert_eq!(record.port, 5310);
        assert_eq!(
            list_instance_names(serve_folder.path()),
            [std::process::id().to_string()]
        );
    }

    #[test]
    fn starting_removes_instances_whose_serve_is_gone_but_keeps_live_ones() {
        let serve_folder = tempfile::tempdir().unwrap();
        let dead_folder = serve_folder.path().join("1");
        let live_folder = serve_folder.path().join("2");

        std::fs::create_dir_all(&dead_folder).unwrap();
        std::fs::create_dir_all(&live_folder).unwrap();
        File::create(dead_folder.join(LOCK_FILE)).unwrap();

        let live_lock = File::create(live_folder.join(LOCK_FILE)).unwrap();

        live_lock.lock().unwrap();
        ServeRegistration::create(serve_folder.path(), 0, None, Path::new("/bin/true")).unwrap();

        let mut expected = vec!["2".to_owned(), std::process::id().to_string()];

        expected.sort();

        assert_eq!(list_instance_names(serve_folder.path()), expected);
    }

    #[test]
    fn the_terminal_finds_the_state_file_and_this_digua_first_on_path() {
        let serve_folder = tempfile::tempdir().unwrap();
        let registration =
            ServeRegistration::create(serve_folder.path(), 0, None, Path::new("/bin/true"))
                .unwrap();
        let search_path = OsString::from("/usr/bin");
        let variables = registration.list_terminal_variables(Some(&search_path));
        let instance_folder = serve_folder.path().join(std::process::id().to_string());
        let expected_path = format!("{}:/usr/bin", instance_folder.join(BIN_FOLDER).display());

        assert_eq!(
            variables,
            [
                (
                    SERVE_STATE_VARIABLE.to_owned(),
                    instance_folder.join(STATE_FILE).into_os_string()
                ),
                (PATH_VARIABLE.to_owned(), OsString::from(expected_path)),
            ]
        );
        assert_eq!(
            std::fs::read_link(instance_folder.join(BIN_FOLDER).join(EXECUTABLE_NAME)).unwrap(),
            PathBuf::from("/bin/true")
        );
    }
}
