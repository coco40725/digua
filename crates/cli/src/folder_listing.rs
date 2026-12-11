use std::path::{Path, PathBuf};

use digua_core::ui_language::UiLanguage;
use serde::Serialize;

const GIT_FOLDER: &str = ".git";
const HIDDEN_PREFIXES: [char; 2] = ['.', '$'];
const DRIVE_MOUNT_ROOT: &str = "/mnt";

/// 起始頁挑資料夾時看到的一層：這個資料夾、上一層、底下沒藏起來的子資料夾，與跳過去的捷徑。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FolderListing {
    path: PathBuf,
    parent: Option<PathBuf>,
    is_repository: bool,
    folders: Vec<FolderEntry>,
    places: Vec<FolderPlace>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
struct FolderPlace {
    label: String,
    path: PathBuf,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
struct FolderEntry {
    name: String,
    path: PathBuf,
    is_repository: bool,
}

impl FolderListing {
    pub fn load(folder: &Path, home: Option<&Path>, language: UiLanguage) -> Result<Self, String> {
        if !folder.is_absolute() {
            return Err(language.select(
                format!(
                    "{} is not a full path; it must start with /",
                    folder.display()
                ),
                format!("{} 不是完整路徑，要從 / 開頭", folder.display()),
            ));
        }

        let folders = load_child_folders(folder, language)?;
        let places = load_places(home, Path::new(DRIVE_MOUNT_ROOT), language);

        Ok(Self {
            path: folder.to_path_buf(),
            parent: folder.parent().map(Path::to_path_buf),
            is_repository: is_repository_root(folder),
            folders,
            places,
        })
    }
}

fn load_places(
    home: Option<&Path>,
    drive_mount_root: &Path,
    language: UiLanguage,
) -> Vec<FolderPlace> {
    let home_place = home.map(|home_folder| FolderPlace {
        label: language.select("Home".to_owned(), "家目錄".to_owned()),
        path: home_folder.to_path_buf(),
    });
    let mut drive_places: Vec<FolderPlace> = std::fs::read_dir(drive_mount_root)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|directory_entry| describe_drive(directory_entry.path(), language))
        .collect();

    drive_places.sort_by(|left, right| left.path.cmp(&right.path));

    home_place.into_iter().chain(drive_places).collect()
}

fn describe_drive(mount_path: PathBuf, language: UiLanguage) -> Option<FolderPlace> {
    let mount_name = mount_path.file_name()?.to_str()?;
    let mut letters = mount_name.chars();
    let drive_letter = letters.next().filter(char::is_ascii_alphabetic)?;

    if letters.next().is_some() || !mount_path.is_dir() {
        return None;
    }

    let letter = drive_letter.to_ascii_uppercase();

    Some(FolderPlace {
        label: language.select(format!("{letter}: drive"), format!("{letter} 槽")),
        path: mount_path,
    })
}

fn load_child_folders(folder: &Path, language: UiLanguage) -> Result<Vec<FolderEntry>, String> {
    let read_failure = |error: std::io::Error| {
        language.select(
            format!("{} could not be opened: {error}", folder.display()),
            format!("{} 打不開：{error}", folder.display()),
        )
    };
    let directory_entries = std::fs::read_dir(folder).map_err(read_failure)?;
    let mut child_folders = Vec::new();

    for directory_entry in directory_entries {
        let child_path = directory_entry.map_err(read_failure)?.path();

        if let Some(child_folder) = describe_visible_folder(child_path) {
            child_folders.push(child_folder);
        }
    }

    child_folders.sort_by_key(|child_folder| child_folder.name.to_lowercase());

    Ok(child_folders)
}

fn describe_visible_folder(child_path: PathBuf) -> Option<FolderEntry> {
    let name = child_path.file_name()?.to_string_lossy().into_owned();

    if name.starts_with(HIDDEN_PREFIXES) || !child_path.is_dir() {
        return None;
    }

    Some(FolderEntry {
        name,
        is_repository: is_repository_root(&child_path),
        path: child_path,
    })
}

fn is_repository_root(folder: &Path) -> bool {
    folder.join(GIT_FOLDER).exists()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_paths::FILESYSTEM_ROOT;

    #[test]
    fn only_visible_child_folders_are_listed_by_name_and_repos_are_marked() {
        let root = tempfile::tempdir().unwrap();

        std::fs::create_dir_all(root.path().join("shop/.git")).unwrap();
        std::fs::create_dir_all(root.path().join("Admin")).unwrap();
        std::fs::create_dir_all(root.path().join(".cache")).unwrap();
        std::fs::create_dir_all(root.path().join("$Recycle.Bin")).unwrap();
        std::fs::write(root.path().join("notes.txt"), "").unwrap();

        let listing = FolderListing::load(root.path(), None, UiLanguage::English).unwrap();
        let names: Vec<&str> = listing
            .folders
            .iter()
            .map(|child_folder| child_folder.name.as_str())
            .collect();
        let repository_flags: Vec<bool> = listing
            .folders
            .iter()
            .map(|child_folder| child_folder.is_repository)
            .collect();

        assert_eq!(names, ["Admin", "shop"]);
        assert_eq!(repository_flags, [false, true]);
        assert_eq!(listing.parent.as_deref(), root.path().parent());
        assert!(!listing.is_repository);
    }

    #[test]
    fn a_repository_root_says_so_about_itself() {
        let root = tempfile::tempdir().unwrap();

        std::fs::create_dir_all(root.path().join(".git")).unwrap();

        assert!(
            FolderListing::load(root.path(), None, UiLanguage::English)
                .unwrap()
                .is_repository
        );
    }

    #[test]
    fn a_relative_or_missing_folder_is_refused() {
        let root = tempfile::tempdir().unwrap();
        let missing_folder = root.path().join("gone");

        assert!(FolderListing::load(Path::new("relative"), None, UiLanguage::English).is_err());
        assert!(FolderListing::load(&missing_folder, None, UiLanguage::English).is_err());
    }

    #[test]
    fn the_filesystem_root_has_no_parent() {
        assert_eq!(
            FolderListing::load(Path::new(FILESYSTEM_ROOT), None, UiLanguage::English)
                .unwrap()
                .parent,
            None
        );
    }

    #[test]
    fn home_comes_first_then_single_letter_mounts_as_drives() {
        let mount_root = tempfile::tempdir().unwrap();

        for mount_name in ["d", "c", "wsl", "wslg"] {
            std::fs::create_dir_all(mount_root.path().join(mount_name)).unwrap();
        }

        std::fs::write(mount_root.path().join("e"), "").unwrap();

        let places = load_places(
            Some(Path::new("/home/me")),
            mount_root.path(),
            UiLanguage::Chinese,
        );
        let english_places = load_places(
            Some(Path::new("/home/me")),
            mount_root.path(),
            UiLanguage::English,
        );
        let labels: Vec<&str> = places.iter().map(|place| place.label.as_str()).collect();
        let english_labels: Vec<&str> = english_places
            .iter()
            .map(|place| place.label.as_str())
            .collect();

        assert_eq!(labels, ["家目錄", "C 槽", "D 槽"]);
        assert_eq!(english_labels, ["Home", "C: drive", "D: drive"]);
        assert_eq!(places[1].path, mount_root.path().join("c"));
    }

    #[test]
    fn without_a_mount_root_there_are_no_drives() {
        let places = load_places(None, Path::new("/no/such/mount/root"), UiLanguage::English);

        assert_eq!(places, Vec::<FolderPlace>::new());
    }
}
