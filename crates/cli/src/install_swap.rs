use std::ffi::OsString;
use std::path::{Path, PathBuf};

const RETIRED_SUFFIX: &str = ".old-digua";

/// 把解開的新版逐項換進安裝資料夾：舊的先改名留著，任何一步失敗就全部換回去。
#[derive(Debug, Default)]
pub struct InstallSwap {
    retired: Vec<(PathBuf, PathBuf)>,
    placed: Vec<PathBuf>,
}

impl InstallSwap {
    pub fn apply(install_folder: &Path, staging_folder: &Path) -> Result<(), String> {
        let entry_names = list_entry_names(staging_folder)?;
        let mut swap = Self::default();

        let replaced = entry_names.iter().try_for_each(|entry_name| {
            swap.replace_entry(install_folder, staging_folder, entry_name)
        });

        if let Err(message) = replaced {
            swap.restore();

            return Err(message);
        }

        swap.remove_retired();

        Ok(())
    }

    pub fn remove_leftovers(install_folder: &Path) {
        let Ok(entries) = std::fs::read_dir(install_folder) else {
            return;
        };
        let retired_paths = entries
            .flatten()
            .filter(|entry| {
                entry
                    .file_name()
                    .to_string_lossy()
                    .ends_with(RETIRED_SUFFIX)
            })
            .map(|entry| entry.path());

        for retired in retired_paths {
            let _ = remove_path(&retired);
        }
    }

    fn replace_entry(
        &mut self,
        install_folder: &Path,
        staging_folder: &Path,
        entry_name: &OsString,
    ) -> Result<(), String> {
        let target = install_folder.join(entry_name);
        let retired = install_folder.join(create_retired_name(entry_name));

        let _ = remove_path(&retired);

        if target.symlink_metadata().is_ok() {
            move_path(&target, &retired)?;
            self.retired.push((target.clone(), retired));
        }

        move_path(&staging_folder.join(entry_name), &target)?;
        self.placed.push(target);

        Ok(())
    }

    fn restore(&self) {
        for placed in &self.placed {
            let _ = remove_path(placed);
        }

        for (original, retired) in self.retired.iter().rev() {
            let _ = std::fs::rename(retired, original);
        }
    }

    fn remove_retired(&self) {
        for (_, retired) in &self.retired {
            let _ = remove_path(retired);
        }
    }
}

fn list_entry_names(folder: &Path) -> Result<Vec<OsString>, String> {
    let entries = std::fs::read_dir(folder)
        .map_err(|error| format!("{} could not be read: {error}", folder.display()))?;

    Ok(entries.flatten().map(|entry| entry.file_name()).collect())
}

fn create_retired_name(entry_name: &OsString) -> OsString {
    let mut retired_name = entry_name.clone();

    retired_name.push(RETIRED_SUFFIX);

    retired_name
}

fn move_path(from_path: &Path, to_path: &Path) -> Result<(), String> {
    std::fs::rename(from_path, to_path).map_err(|error| {
        format!(
            "{} could not be moved to {}: {error}; close every running digua and try again",
            from_path.display(),
            to_path.display()
        )
    })
}

fn remove_path(path: &Path) -> std::io::Result<()> {
    if path.is_dir() {
        std::fs::remove_dir_all(path)
    } else {
        std::fs::remove_file(path)
    }
}

#[cfg(test)]
fn write_entry(folder: &Path, name: &str, text: &str) {
    let path = folder.join(name);

    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, text).unwrap();
}

#[cfg(test)]
fn list_names(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect();

    names.sort();

    names
}

/// 功能：更新 digua
/// 規則：有新版就下載換上，並說從哪一版換到哪一版；已是最新就說明
#[cfg(test)]
mod version_upgrade_tests {
    use super::*;

    /// digua 的舊檔都換掉，自己放的 `notes.txt` 還在
    #[test]
    fn new_entries_replace_old_ones_and_nothing_old_is_left() {
        let install = tempfile::tempdir().unwrap();
        let staging = tempfile::tempdir().unwrap();

        write_entry(install.path(), "digua", "old");
        write_entry(install.path(), "extractor/old.dll", "old");
        write_entry(install.path(), "notes.txt", "kept");
        write_entry(staging.path(), "digua", "new");
        write_entry(staging.path(), "extractor/new.dll", "new");

        InstallSwap::apply(install.path(), staging.path()).unwrap();

        assert_eq!(
            list_names(install.path()),
            ["digua", "extractor", "notes.txt"]
        );
        assert_eq!(
            std::fs::read_to_string(install.path().join("digua")).unwrap(),
            "new"
        );
        assert_eq!(list_names(&install.path().join("extractor")), ["new.dll"]);
    }
}

/// 功能：更新 digua
/// 規則：更新到一半失敗，會換回原本的版本
#[cfg(test)]
mod failed_upgrade_tests {
    use super::*;

    /// 換完主程式後下一個檔案換不了，主程式換回舊的
    #[test]
    fn a_failed_step_puts_every_old_entry_back() {
        let install = tempfile::tempdir().unwrap();
        let staging = tempfile::tempdir().unwrap();

        write_entry(install.path(), "digua", "old");
        write_entry(install.path(), "extractor/old.dll", "old");
        write_entry(staging.path(), "digua", "new");
        write_entry(staging.path(), "extractor/new.dll", "new");

        let mut swap = InstallSwap::default();
        let digua_name = OsString::from("digua");
        let missing_name = OsString::from("missing");

        swap.replace_entry(install.path(), staging.path(), &digua_name)
            .unwrap();
        assert!(
            swap.replace_entry(install.path(), staging.path(), &missing_name)
                .is_err()
        );
        swap.restore();

        assert_eq!(list_names(install.path()), ["digua", "extractor"]);
        assert_eq!(
            std::fs::read_to_string(install.path().join("digua")).unwrap(),
            "old"
        );
    }
}
