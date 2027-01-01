use std::path::{Path, PathBuf};

const CSHARP_FILE: &str = "digua-extractor-csharp.dll";
const TYPESCRIPT_FILE: &str = "digua-extractor-typescript.cjs";
const CSHARP_BUILD_OUTPUT: &str = "extractors/csharp/src/Digua.Extractor.CSharp/bin/Release/net8.0";
const TYPESCRIPT_BUILD_OUTPUT: &str = "extractors/typescript/dist";
const RELEASE_FOLDER: &str = "extractor";
const SEARCHED_ANCESTORS: usize = 4;

/// 起始頁找到的兩個 extractor；找不到的那個是 `None`。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ExtractorPaths {
    pub csharp: Option<PathBuf>,
    pub typescript: Option<PathBuf>,
}

impl ExtractorPaths {
    pub fn locate(executable: &Path, overrides: Self) -> Self {
        let executable_folder = executable.parent().unwrap_or(executable);
        let csharp_candidates =
            list_candidates(executable_folder, CSHARP_FILE, CSHARP_BUILD_OUTPUT);
        let typescript_candidates =
            list_candidates(executable_folder, TYPESCRIPT_FILE, TYPESCRIPT_BUILD_OUTPUT);

        Self {
            csharp: overrides
                .csharp
                .or_else(|| find_existing(csharp_candidates)),
            typescript: overrides
                .typescript
                .or_else(|| find_existing(typescript_candidates)),
        }
    }

    pub fn read_overrides() -> Self {
        Self {
            csharp: std::env::var_os("DIGUA_CSHARP_EXTRACTOR").map(PathBuf::from),
            typescript: std::env::var_os("DIGUA_TYPESCRIPT_EXTRACTOR").map(PathBuf::from),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.csharp.is_none() && self.typescript.is_none()
    }
}

fn list_candidates(executable_folder: &Path, file_name: &str, build_output: &str) -> Vec<PathBuf> {
    let next_to_executable = [
        executable_folder.join(RELEASE_FOLDER).join(file_name),
        executable_folder.join(file_name),
    ];
    let build_outputs = executable_folder
        .ancestors()
        .take(SEARCHED_ANCESTORS)
        .map(|ancestor| ancestor.join(build_output).join(file_name));

    next_to_executable
        .into_iter()
        .chain(build_outputs)
        .collect()
}

fn find_existing(candidates: Vec<PathBuf>) -> Option<PathBuf> {
    candidates.into_iter().find(|candidate| candidate.is_file())
}

/// 功能：檢查分析環境
/// 規則：extractor 優先用指定的，再找 digua 旁邊，最後找原始碼的 build 結果
#[cfg(test)]
mod extractor_search_tests {
    use super::*;

    /// 指定了 C# extractor 就用它；TypeScript 的找不到就說沒有
    #[test]
    fn overrides_win_and_missing_files_are_not_reported() {
        let release = tempfile::tempdir().unwrap();
        let executable = release.path().join("digua");
        let override_path = PathBuf::from("/opt/digua-extractor-csharp.dll");
        let overrides = ExtractorPaths {
            csharp: Some(override_path.clone()),
            typescript: None,
        };
        let located = ExtractorPaths::locate(&executable, overrides);

        assert_eq!(located.csharp, Some(override_path));
        assert_eq!(located.typescript, None);
    }

    /// 放在 digua 旁邊 `extractor` 資料夾裡的找得到
    #[test]
    fn an_extractor_next_to_the_binary_is_found() {
        let release = tempfile::tempdir().unwrap();
        let bundled = release.path().join(RELEASE_FOLDER).join(TYPESCRIPT_FILE);

        std::fs::create_dir_all(release.path().join(RELEASE_FOLDER)).unwrap();
        std::fs::write(&bundled, "").unwrap();

        let located =
            ExtractorPaths::locate(&release.path().join("digua"), ExtractorPaths::default());

        assert_eq!(located.typescript, Some(bundled));
        assert!(!located.is_empty());
    }

    /// 先找 digua 旁邊的，再找 `extractors/typescript/dist`
    #[test]
    fn release_folder_comes_first_then_the_repo_build_output() {
        let candidates = list_candidates(
            Path::new("/work/digua/target/release"),
            TYPESCRIPT_FILE,
            TYPESCRIPT_BUILD_OUTPUT,
        );

        assert_eq!(
            candidates.first(),
            Some(&PathBuf::from(
                "/work/digua/target/release/extractor/digua-extractor-typescript.cjs"
            ))
        );
        assert!(candidates.contains(&PathBuf::from(
            "/work/digua/extractors/typescript/dist/digua-extractor-typescript.cjs"
        )));
    }
}
