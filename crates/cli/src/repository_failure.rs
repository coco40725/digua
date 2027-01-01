use std::path::{Path, PathBuf};

use digua_core::ui_language::UiLanguage;

use crate::git;

const DUBIOUS_OWNERSHIP: &str = "dubious ownership";
const UNTRUSTED_REPOSITORY_MARKER: &str = "repository at '";

/// 從一個資料夾找不到 repo 根目錄的原因：路徑不對、git 不信任這個 repo、不在 repo 裡。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RepositoryFailure {
    NotAbsolute(PathBuf),
    NotFolder(PathBuf),
    TrustRefused(String),
    Untrusted(PathBuf),
    NotRepository(PathBuf),
}

impl RepositoryFailure {
    pub fn describe(&self, language: UiLanguage) -> String {
        match self {
            Self::NotAbsolute(folder) => language.select(
                format!("{} is not a full path; it must start with /", folder.display()),
                format!("{} 不是完整路徑，要從 / 開頭", folder.display()),
            ),
            Self::NotFolder(folder) => language.select(
                format!("{} is not a folder, or it does not exist", folder.display()),
                format!("{} 不是資料夾，或資料夾不存在", folder.display()),
            ),
            Self::TrustRefused(git_message) => git_message.clone(),
            Self::Untrusted(repository) => language.select(
                format!(
                    "{} is owned by someone else, so git refuses to read it (common for the C: and D: drives in WSL). Trust this repository to analyze it",
                    repository.display()
                ),
                format!(
                    "{} 的擁有者不是你，git 為了安全不肯讀它（WSL 裡的 C 槽、D 槽常這樣）。信任這個 repo 之後才能分析",
                    repository.display()
                ),
            ),
            Self::NotRepository(folder) => language.select(
                format!("{} is not inside a git repository", folder.display()),
                format!("{} 不在 git repo 裡", folder.display()),
            ),
        }
    }
}

pub fn find_repository(folder: &Path) -> Result<PathBuf, RepositoryFailure> {
    if !folder.is_absolute() {
        return Err(RepositoryFailure::NotAbsolute(folder.to_path_buf()));
    }

    if !folder.is_dir() {
        return Err(RepositoryFailure::NotFolder(folder.to_path_buf()));
    }

    git::find_toplevel(folder)
        .map_err(|git_message| classify_toplevel_failure(folder, &git_message))
}

pub fn trust_repository(folder: &Path) -> Result<PathBuf, RepositoryFailure> {
    match find_repository(folder) {
        Err(RepositoryFailure::Untrusted(repository)) => {
            git::add_safe_directory(&repository).map_err(RepositoryFailure::TrustRefused)?;

            find_repository(&repository)
        }
        lookup => lookup,
    }
}

fn classify_toplevel_failure(folder: &Path, git_message: &str) -> RepositoryFailure {
    if !git_message.contains(DUBIOUS_OWNERSHIP) {
        return RepositoryFailure::NotRepository(folder.to_path_buf());
    }

    let repository =
        find_untrusted_repository(git_message).map_or_else(|| folder.to_path_buf(), PathBuf::from);

    RepositoryFailure::Untrusted(repository)
}

fn find_untrusted_repository(git_message: &str) -> Option<&str> {
    let (_, after_marker) = git_message.split_once(UNTRUSTED_REPOSITORY_MARKER)?;

    after_marker
        .split_once('\'')
        .map(|(repository, _)| repository)
}

/// 功能：加入專案
/// 規則：選到 git repo 裡任何一層資料夾，都會加入整個 repo 並記住它；不在 repo 裡就說明原因
#[cfg(test)]
mod repository_root_tests {
    use super::*;

    /// 選 `/tmp`，中文和英文訊息都說它不在 git repo 裡
    #[test]
    fn any_other_git_failure_still_says_it_is_not_a_repo() {
        let git_message = "/tmp is not a git repo: fatal: not a git repository";

        let failure = classify_toplevel_failure(Path::new("/tmp"), git_message);

        assert_eq!(
            failure.describe(UiLanguage::Chinese),
            "/tmp 不在 git repo 裡"
        );
        assert_eq!(
            failure.describe(UiLanguage::English),
            "/tmp is not inside a git repository"
        );
    }
}

/// 功能：加入專案
/// 規則：git 因為擁有者不同而不肯讀的 repo，會先問要不要信任，信任後才加入
#[cfg(test)]
mod untrusted_repositories_tests {
    use super::*;

    /// 選 `/mnt/d/shop/src`，要信任的是 `/mnt/d/shop`
    #[test]
    fn a_repo_git_refuses_to_trust_points_at_its_root_not_the_picked_subfolder() {
        let git_message = "/repo is not a git repo: fatal: detected dubious ownership in repository at '/mnt/d/shop'";

        let failure = classify_toplevel_failure(Path::new("/mnt/d/shop/src"), git_message);

        assert_eq!(
            failure,
            RepositoryFailure::Untrusted(PathBuf::from("/mnt/d/shop"))
        );
    }
}
