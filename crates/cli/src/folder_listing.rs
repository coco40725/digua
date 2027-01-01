use std::path::{Path, PathBuf};

use digua_core::ui_language::UiLanguage;
use serde::Serialize;

const GIT_FOLDER: &str = ".git";
const HIDDEN_PREFIXES: [char; 2] = ['.', '$'];
#[cfg(not(windows))]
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
                format!("{} is not a full path", folder.display()),
                format!("{} 不是完整路徑", folder.display()),
            ));
        }

        let folders = load_child_folders(folder, language)?;
        let places = load_system_places(home, language);

        Ok(Self {
            path: folder.to_path_buf(),
            parent: folder.parent().map(Path::to_path_buf),
            is_repository: is_repository_root(folder),
            folders,
            places,
        })
    }
}

fn create_home_place(home: Option<&Path>, language: UiLanguage) -> Option<FolderPlace> {
    home.map(|home_folder| FolderPlace {
        label: language.select("Home".to_owned(), "家目錄".to_owned()),
        path: home_folder.to_path_buf(),
    })
}

fn format_drive_label(letter: char, language: UiLanguage) -> String {
    language.select(format!("{letter}: drive"), format!("{letter} 槽"))
}

fn load_system_places(home: Option<&Path>, language: UiLanguage) -> Vec<FolderPlace> {
    #[cfg(windows)]
    {
        create_home_place(home, language)
            .into_iter()
            .chain(load_windows_drives(language))
            .chain(load_wsl_places())
            .collect()
    }

    #[cfg(not(windows))]
    {
        load_mount_places(home, Path::new(DRIVE_MOUNT_ROOT), language)
    }
}

#[cfg(any(not(windows), test))]
fn load_mount_places(
    home: Option<&Path>,
    drive_mount_root: &Path,
    language: UiLanguage,
) -> Vec<FolderPlace> {
    let home_place = create_home_place(home, language);
    let mut drive_places: Vec<FolderPlace> = std::fs::read_dir(drive_mount_root)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|directory_entry| describe_drive(directory_entry.path(), language))
        .collect();

    drive_places.sort_by(|left, right| left.path.cmp(&right.path));

    home_place.into_iter().chain(drive_places).collect()
}

#[cfg(any(not(windows), test))]
fn describe_drive(mount_path: PathBuf, language: UiLanguage) -> Option<FolderPlace> {
    let mount_name = mount_path.file_name()?.to_str()?;
    let mut letters = mount_name.chars();
    let drive_letter = letters.next().filter(char::is_ascii_alphabetic)?;

    if letters.next().is_some() || !mount_path.is_dir() {
        return None;
    }

    let letter = drive_letter.to_ascii_uppercase();

    Some(FolderPlace {
        label: format_drive_label(letter, language),
        path: mount_path,
    })
}

#[cfg(windows)]
fn load_windows_drives(language: UiLanguage) -> Vec<FolderPlace> {
    ('A'..='Z')
        .filter_map(|letter| {
            let drive_path = PathBuf::from(format!("{letter}:\\"));

            drive_path.is_dir().then(|| FolderPlace {
                label: format_drive_label(letter, language),
                path: drive_path,
            })
        })
        .collect()
}

#[cfg(windows)]
fn load_wsl_places() -> Vec<FolderPlace> {
    let output = std::process::Command::new("wsl.exe")
        .args(["--list", "--quiet"])
        .env("WSL_UTF8", "1")
        .output();

    match output {
        Ok(completed) if completed.status.success() => parse_wsl_distributions(&completed.stdout)
            .iter()
            .map(|distribution| build_wsl_place(distribution))
            .collect(),
        _ => Vec::new(),
    }
}

#[cfg(any(windows, test))]
fn decode_wsl_output(raw_output: &[u8]) -> String {
    if !raw_output.contains(&0) {
        return String::from_utf8_lossy(raw_output).into_owned();
    }

    let units: Vec<u16> = raw_output
        .as_chunks::<2>()
        .0
        .iter()
        .map(|pair| u16::from_le_bytes(*pair))
        .collect();

    String::from_utf16_lossy(&units)
}

#[cfg(any(windows, test))]
fn parse_wsl_distributions(raw_output: &[u8]) -> Vec<String> {
    decode_wsl_output(raw_output)
        .trim_start_matches('\u{feff}')
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(str::to_owned)
        .collect()
}

#[cfg(any(windows, test))]
fn build_wsl_place(distribution: &str) -> FolderPlace {
    FolderPlace {
        label: format!("WSL: {distribution}"),
        path: PathBuf::from(format!("\\\\wsl.localhost\\{distribution}\\")),
    }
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

/// 功能：加入專案
/// 規則：挑資料夾時只列看得到的子資料夾，照名稱排，並標出哪些是 repo
#[cfg(test)]
mod folder_listing_tests {
    use super::*;
    use crate::test_paths::FILESYSTEM_ROOT;

    /// `.cache`、`$Recycle.Bin` 和檔案都不列，`Admin` 排在 `shop` 前面，只有 `shop` 標成 repo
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

    /// 打開的資料夾本身就是 repo 時也會標出來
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

    /// 到了根目錄就沒有上一層
    #[test]
    fn the_filesystem_root_has_no_parent() {
        assert_eq!(
            FolderListing::load(Path::new(FILESYSTEM_ROOT), None, UiLanguage::English)
                .unwrap()
                .parent,
            None
        );
    }

    /// 相對路徑或不存在的資料夾都打不開
    #[test]
    fn a_relative_or_missing_folder_is_refused() {
        let root = tempfile::tempdir().unwrap();
        let missing_folder = root.path().join("gone");

        assert!(FolderListing::load(Path::new("relative"), None, UiLanguage::English).is_err());
        assert!(FolderListing::load(&missing_folder, None, UiLanguage::English).is_err());
    }
}

/// 功能：加入專案
/// 規則：挑資料夾的捷徑先列家目錄，再列 C 槽、D 槽等磁碟；Windows 上也列出 WSL
#[cfg(test)]
mod folder_shortcuts_tests {
    use super::*;

    /// `/mnt` 底下有 `c`、`d`、`wsl`，只列家目錄、C 槽、D 槽；英文介面顯示英文名稱
    #[test]
    fn home_comes_first_then_single_letter_mounts_as_drives() {
        let mount_root = tempfile::tempdir().unwrap();

        for mount_name in ["d", "c", "wsl", "wslg"] {
            std::fs::create_dir_all(mount_root.path().join(mount_name)).unwrap();
        }

        std::fs::write(mount_root.path().join("e"), "").unwrap();

        let places = load_mount_places(
            Some(Path::new("/home/me")),
            mount_root.path(),
            UiLanguage::Chinese,
        );
        let english_places = load_mount_places(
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

    /// 沒有 `/mnt` 時不列磁碟
    #[test]
    fn without_a_mount_root_there_are_no_drives() {
        let places = load_mount_places(None, Path::new("/no/such/mount/root"), UiLanguage::English);

        assert_eq!(places, Vec::<FolderPlace>::new());
    }

    /// `Ubuntu` 顯示成「WSL: Ubuntu」，路徑是 `\\wsl.localhost\Ubuntu\`
    #[test]
    fn wsl_place_uses_localhost_unc_root() {
        let place = build_wsl_place("Ubuntu");

        assert_eq!(place.label, "WSL: Ubuntu");
        assert_eq!(place.path, PathBuf::from("\\\\wsl.localhost\\Ubuntu\\"));
    }

    /// `wsl.exe` 用 UTF-8 或 UTF-16 輸出都讀得出名稱；沒有輸出就不列
    #[test]
    fn wsl_distributions_parse_from_utf8_utf16_and_empty_output() {
        assert_eq!(
            parse_wsl_distributions(b"Ubuntu\nDebian\r\n\n"),
            vec!["Ubuntu", "Debian"]
        );

        let mut utf16_bytes = vec![0xff, 0xfe];

        for unit in "Ubuntu-24.04\r\n".encode_utf16() {
            utf16_bytes.extend_from_slice(&unit.to_le_bytes());
        }

        assert_eq!(parse_wsl_distributions(&utf16_bytes), vec!["Ubuntu-24.04"]);
        assert_eq!(parse_wsl_distributions(b""), Vec::<String>::new());
    }
}
