use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};

#[cfg(windows)]
const DEFAULT_EXTENSIONS: &str = ".COM;.EXE;.BAT;.CMD";

/// 一個資料夾裡，名字叫 `program` 的程式可能的檔名：Unix 就是原名，Windows 照 `PATHEXT` 補上副檔名。
pub fn list_program_candidates(folder: &Path, program: &str) -> Vec<PathBuf> {
    list_extensions()
        .iter()
        .map(|extension| {
            let mut file_name = OsString::from(program);

            file_name.push(extension);

            folder.join(file_name)
        })
        .collect()
}

pub fn find_executable_on_path(program: &str, search_path: Option<&OsStr>) -> Option<PathBuf> {
    let folders = search_path.map(std::env::split_paths).into_iter().flatten();

    folders
        .flat_map(|folder| list_program_candidates(&folder, program))
        .find(|candidate| is_executable(candidate))
}

#[cfg(unix)]
pub fn is_executable(candidate: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;

    const EXECUTE_BITS: u32 = 0o111;

    std::fs::metadata(candidate).is_ok_and(|metadata| {
        metadata.is_file() && metadata.permissions().mode() & EXECUTE_BITS != 0
    })
}

#[cfg(not(unix))]
pub fn is_executable(candidate: &Path) -> bool {
    candidate.is_file()
}

#[cfg(windows)]
fn list_extensions() -> Vec<OsString> {
    let configured = std::env::var("PATHEXT").unwrap_or_else(|_| DEFAULT_EXTENSIONS.to_owned());

    std::iter::once(String::new())
        .chain(
            configured
                .split(';')
                .filter(|extension| !extension.is_empty())
                .map(str::to_lowercase),
        )
        .map(OsString::from)
        .collect()
}

#[cfg(not(windows))]
fn list_extensions() -> Vec<OsString> {
    vec![OsString::new()]
}

/// 功能：檢查分析環境
/// 規則：只有能執行的檔案才算找到程式
#[cfg(test)]
mod executable_files_tests {
    use super::*;

    /// PATH 上有個不能執行的 `git` 檔不算；加上執行權限才算
    #[test]
    #[cfg(unix)]
    fn only_a_file_with_an_execute_bit_counts_as_a_program() {
        use std::os::unix::fs::PermissionsExt;

        let folder = tempfile::tempdir().unwrap();
        let readable = folder.path().join("git");

        std::fs::write(&readable, "").unwrap();
        std::fs::set_permissions(&readable, std::fs::Permissions::from_mode(0o644)).unwrap();

        let search_path = OsString::from(folder.path());

        assert_eq!(find_executable_on_path("git", Some(&search_path)), None);

        std::fs::set_permissions(&readable, std::fs::Permissions::from_mode(0o755)).unwrap();

        assert_eq!(
            find_executable_on_path("git", Some(&search_path)),
            Some(readable)
        );
    }

    /// 在 Windows 上找 `claude`，找得到 `claude.cmd`（只在 Windows 跑）
    #[test]
    #[cfg(windows)]
    fn a_program_is_found_by_its_pathext_extension() {
        let folder = tempfile::tempdir().unwrap();
        let script = folder.path().join("claude.cmd");

        std::fs::write(&script, "").unwrap();

        let search_path = OsString::from(folder.path());
        let found = find_executable_on_path("claude", Some(&search_path)).unwrap();

        assert!(
            found
                .to_string_lossy()
                .to_lowercase()
                .ends_with("claude.cmd")
        );
    }
}
