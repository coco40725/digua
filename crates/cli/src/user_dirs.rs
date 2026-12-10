use std::ffi::OsString;
use std::path::{Path, PathBuf};

const APPLICATION_FOLDER: &str = "digua";
const PROJECTS_FILE: &str = "projects.json";
const SERVE_FOLDER: &str = "serve";

/// 起始頁用到的使用者資料夾：設定（記得的 repo）、快取（做好的報告）、挑資料夾的起點。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UserDirs {
    pub config: PathBuf,
    pub cache: PathBuf,
    pub home: Option<PathBuf>,
}

impl UserDirs {
    pub fn load() -> Result<Self, String> {
        Self::resolve(
            std::env::var_os("XDG_CONFIG_HOME"),
            std::env::var_os("XDG_CACHE_HOME"),
            std::env::var_os("HOME"),
        )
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
        .ok_or_else(|| "set HOME or XDG_CONFIG_HOME and XDG_CACHE_HOME".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn xdg_folders_win_over_home() {
        let user_dirs = UserDirs::resolve(
            Some("/xdg/config".into()),
            Some("/xdg/cache".into()),
            Some("/home/coco".into()),
        )
        .unwrap();

        assert_eq!(
            user_dirs.projects_file(),
            PathBuf::from("/xdg/config/digua/projects.json")
        );
        assert_eq!(user_dirs.cache, PathBuf::from("/xdg/cache/digua"));
    }

    #[test]
    fn relative_or_missing_xdg_folders_fall_back_to_home() {
        let user_dirs =
            UserDirs::resolve(Some("relative".into()), None, Some("/home/coco".into())).unwrap();

        assert_eq!(user_dirs.config, PathBuf::from("/home/coco/.config/digua"));
        assert_eq!(user_dirs.cache, PathBuf::from("/home/coco/.cache/digua"));
        assert_eq!(user_dirs.home, Some(PathBuf::from("/home/coco")));
    }

    #[test]
    fn a_relative_home_is_no_home() {
        let user_dirs = UserDirs::resolve(
            Some("/xdg".into()),
            Some("/xdg".into()),
            Some("home".into()),
        )
        .unwrap();

        assert_eq!(user_dirs.home, None);
    }

    #[test]
    fn without_home_or_xdg_there_is_no_folder() {
        assert!(UserDirs::resolve(None, None, None).is_err());
    }
}
