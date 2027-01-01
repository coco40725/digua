use std::ffi::OsString;
use std::path::{Path, PathBuf};

const APPLICATION_FOLDER: &str = "digua";
const PROJECTS_FILE: &str = "projects.json";
const SERVE_FOLDER: &str = "serve";
const CONFIG_VARIABLE: &str = "XDG_CONFIG_HOME";
const CACHE_VARIABLE: &str = "XDG_CACHE_HOME";
#[cfg(not(windows))]
const PLATFORM_VARIABLES: [Option<&str>; 3] = [None, None, Some("HOME")];
#[cfg(windows)]
const PLATFORM_VARIABLES: [Option<&str>; 3] =
    [Some("APPDATA"), Some("LOCALAPPDATA"), Some("USERPROFILE")];

/// 起始頁用到的使用者資料夾：設定（記得的 repo）、快取（做好的報告）、挑資料夾的起點。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UserDirs {
    pub config: PathBuf,
    pub cache: PathBuf,
    pub home: Option<PathBuf>,
}

impl UserDirs {
    pub fn load() -> Result<Self, String> {
        let [platform_config, platform_cache, _] = PLATFORM_VARIABLES;

        Self::resolve(
            read_first_variable(&[Some(CONFIG_VARIABLE), platform_config]),
            read_first_variable(&[Some(CACHE_VARIABLE), platform_cache]),
            Self::load_home(),
        )
    }

    pub fn load_home() -> Option<OsString> {
        let [_, _, home_variable] = PLATFORM_VARIABLES;

        read_first_variable(&[home_variable])
    }

    pub fn resolve(
        xdg_config: Option<OsString>,
        xdg_cache: Option<OsString>,
        home: Option<OsString>,
    ) -> Result<Self, String> {
        let home_folder = home
            .map(PathBuf::from)
            .filter(|folder| folder.is_absolute());
        let config = resolve_folder(xdg_config, home_folder.as_deref(), ".config")?;
        let cache = resolve_folder(xdg_cache, home_folder.as_deref(), ".cache")?;

        Ok(Self {
            config: config.join(APPLICATION_FOLDER),
            cache: cache.join(APPLICATION_FOLDER),
            home: home_folder,
        })
    }

    pub fn projects_file(&self) -> PathBuf {
        self.config.join(PROJECTS_FILE)
    }

    pub fn serve_folder(&self) -> PathBuf {
        self.cache.join(SERVE_FOLDER)
    }
}

fn read_first_variable(names: &[Option<&str>]) -> Option<OsString> {
    names
        .iter()
        .flatten()
        .find_map(|name| std::env::var_os(name).filter(|value| !value.is_empty()))
}

fn resolve_folder(
    xdg_folder: Option<OsString>,
    home_folder: Option<&Path>,
    home_relative: &str,
) -> Result<PathBuf, String> {
    let xdg_path = xdg_folder
        .map(PathBuf::from)
        .filter(|folder| folder.is_absolute());

    xdg_path
        .or_else(|| home_folder.map(|home| home.join(home_relative)))
        .ok_or_else(|| format!("set {CONFIG_VARIABLE} and {CACHE_VARIABLE}, or the home folder"))
}

/// 功能：最近開過的報告
/// 規則：專案清單和報告存在使用者的設定和快取資料夾
#[cfg(test)]
mod user_folders_tests {
    use super::*;
    use crate::test_paths::{create_absolute_path, create_absolute_variable};

    /// 設了 XDG 資料夾就存在那裡，不存在家目錄
    #[test]
    fn xdg_folders_win_over_home() {
        let user_dirs = UserDirs::resolve(
            Some(create_absolute_variable("xdg/config")),
            Some(create_absolute_variable("xdg/cache")),
            Some(create_absolute_variable("home/coco")),
        )
        .unwrap();

        assert_eq!(
            user_dirs.projects_file(),
            create_absolute_path("xdg/config/digua/projects.json")
        );
        assert_eq!(user_dirs.cache, create_absolute_path("xdg/cache/digua"));
    }

    /// XDG 沒設或設成相對路徑，就存在家目錄的 `.config/digua` 和 `.cache/digua`
    #[test]
    fn relative_or_missing_xdg_folders_fall_back_to_home() {
        let user_dirs = UserDirs::resolve(
            Some("relative".into()),
            None,
            Some(create_absolute_variable("home/coco")),
        )
        .unwrap();

        assert_eq!(
            user_dirs.config,
            create_absolute_path("home/coco/.config/digua")
        );
        assert_eq!(
            user_dirs.cache,
            create_absolute_path("home/coco/.cache/digua")
        );
        assert_eq!(user_dirs.home, Some(create_absolute_path("home/coco")));
    }

    /// 家目錄設成相對路徑，當成沒有家目錄
    #[test]
    fn a_relative_home_is_no_home() {
        let user_dirs = UserDirs::resolve(
            Some(create_absolute_variable("xdg")),
            Some(create_absolute_variable("xdg")),
            Some("home".into()),
        )
        .unwrap();

        assert_eq!(user_dirs.home, None);
    }

    /// 兩種都沒有就報錯
    #[test]
    fn without_home_or_xdg_there_is_no_folder() {
        assert!(UserDirs::resolve(None, None, None).is_err());
    }
}
