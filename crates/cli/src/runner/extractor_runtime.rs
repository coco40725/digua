use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};

use crate::extract_step::ExtractStep;
use crate::program_search::list_program_candidates;
use crate::user_dirs::UserDirs;

const DOTNET_INSTALL_FOLDER: &str = ".dotnet";
const DOTNET_VERSION_ARGUMENTS: [&str; 2] = ["--version", "--list-runtimes"];
const NODE_VERSION_ARGUMENTS: [&str; 1] = ["--version"];
#[cfg(not(windows))]
const DOTNET_SYSTEM_FOLDERS: [&str; 3] = [
    "/usr/share/dotnet",
    "/usr/lib/dotnet",
    "/usr/local/share/dotnet",
];
#[cfg(windows)]
const DOTNET_SYSTEM_FOLDERS: [&str; 2] = [
    "C:\\Program Files\\dotnet",
    "C:\\Program Files (x86)\\dotnet",
];

/// 跑 extractor 用的程式：C# 的 `.dll` 交給 dotnet，TypeScript 的 `.cjs` 交給 node。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExtractorRuntime {
    Dotnet,
    Node,
}

impl ExtractorRuntime {
    pub fn extract_step(self) -> ExtractStep {
        match self {
            Self::Dotnet => ExtractStep::Csharp,
            Self::Node => ExtractStep::Typescript,
        }
    }

    pub fn program(self) -> String {
        self.locate().map_or_else(
            || self.program_name().to_owned(),
            |program| program.display().to_string(),
        )
    }

    pub fn locate(self) -> Option<PathBuf> {
        let home = UserDirs::load_home();
        let dotnet_root = std::env::var_os("DOTNET_ROOT");
        let install_folders = self.list_install_folders(home, dotnet_root);
        let configured = std::env::var_os(self.variable());
        let search_path = std::env::var_os("PATH");

        self.find_program(configured, search_path, &install_folders)
    }

    pub fn find_broken_setting(self) -> Option<PathBuf> {
        let configured_value = std::env::var_os(self.variable())?;
        let configured_program = PathBuf::from(configured_value);

        (!is_present(&configured_program)).then_some(configured_program)
    }

    pub fn variable(self) -> &'static str {
        match self {
            Self::Dotnet => "DIGUA_DOTNET",
            Self::Node => "DIGUA_NODE",
        }
    }

    pub fn find_root(self, program: &Path) -> Option<PathBuf> {
        match self {
            Self::Dotnet if program.is_absolute() => program.parent().map(Path::to_path_buf),
            Self::Dotnet | Self::Node => None,
        }
    }

    pub fn list_version_arguments(self) -> &'static [&'static str] {
        match self {
            Self::Dotnet => &DOTNET_VERSION_ARGUMENTS,
            Self::Node => &NODE_VERSION_ARGUMENTS,
        }
    }

    fn program_name(self) -> &'static str {
        match self {
            Self::Dotnet => "dotnet",
            Self::Node => "node",
        }
    }

    fn list_install_folders(
        self,
        home: Option<OsString>,
        dotnet_root: Option<OsString>,
    ) -> Vec<PathBuf> {
        let Self::Dotnet = self else {
            return Vec::new();
        };
        let root_folder = dotnet_root.map(PathBuf::from);
        let home_folder =
            home.map(|home_path| PathBuf::from(home_path).join(DOTNET_INSTALL_FOLDER));
        let system_folders = DOTNET_SYSTEM_FOLDERS.iter().map(PathBuf::from);

        root_folder
            .into_iter()
            .chain(home_folder)
            .chain(system_folders)
            .collect()
    }

    fn find_program(
        self,
        configured: Option<OsString>,
        search_path: Option<OsString>,
        install_folders: &[PathBuf],
    ) -> Option<PathBuf> {
        if let Some(configured_value) = configured {
            let configured_program = PathBuf::from(configured_value);

            return is_present(&configured_program).then_some(configured_program);
        }

        let path_folders: Vec<PathBuf> = search_path.map_or_else(Vec::new, |path_value| {
            std::env::split_paths(&path_value).collect()
        });

        path_folders
            .iter()
            .chain(install_folders)
            .flat_map(|folder| list_program_candidates(folder, self.program_name()))
            .find(|candidate| candidate.is_file())
    }
}

fn is_present(program: &Path) -> bool {
    let folder = program.parent().unwrap_or_else(|| Path::new(""));
    let program_name = program
        .file_name()
        .and_then(OsStr::to_str)
        .unwrap_or_default();

    list_program_candidates(folder, program_name)
        .iter()
        .any(|candidate| candidate.is_file())
}

/// 功能：檢查分析環境
/// 規則：找 .NET 和 Node 時，先看指定的路徑，再找 PATH；.NET 還會找它的安裝資料夾
#[cfg(test)]
mod runtime_search_tests {
    use super::*;

    /// 指定了 .NET 的路徑就用它，不用 PATH 上的；Node 不會去安裝資料夾找
    #[test]
    fn the_variable_wins_and_node_has_no_install_folders() {
        let root = tempfile::tempdir().unwrap();
        let configured_program = create_program(&root.path().join("opt/dotnet"), "dotnet");

        create_program(&root.path().join("bin"), "dotnet");
        create_program(&root.path().join("home/.dotnet"), "node");

        let node_folders = ExtractorRuntime::Node
            .list_install_folders(Some(root.path().join("home").into()), None);

        assert_eq!(
            ExtractorRuntime::Dotnet.find_program(
                Some(configured_program.clone().into()),
                Some(root.path().join("bin").into()),
                &[]
            ),
            Some(configured_program)
        );
        assert_eq!(
            ExtractorRuntime::Node.find_program(None, None, &node_folders),
            None
        );
        assert_eq!(
            ExtractorRuntime::Node.find_root(Path::new("/usr/bin/node")),
            None
        );
    }

    /// PATH 和 `~/.dotnet` 都有 .NET，用 PATH 上的
    #[test]
    fn dotnet_on_the_path_comes_before_the_install_folders() {
        let root = tempfile::tempdir().unwrap();
        let on_path = create_program(&root.path().join("bin"), "dotnet");

        create_program(&root.path().join("home/.dotnet"), "dotnet");

        let install_folders = ExtractorRuntime::Dotnet
            .list_install_folders(Some(root.path().join("home").into()), None);
        let found = ExtractorRuntime::Dotnet.find_program(
            None,
            Some(root.path().join("bin").into()),
            &install_folders,
        );

        assert_eq!(found, Some(on_path));
    }

    /// .NET 裝在 `~/.dotnet`，沒放進 PATH 也找得到
    #[test]
    fn dotnet_installed_by_the_install_script_is_found_without_the_path() {
        let root = tempfile::tempdir().unwrap();
        let installed = create_program(&root.path().join("home/.dotnet"), "dotnet");
        let install_folders = ExtractorRuntime::Dotnet
            .list_install_folders(Some(root.path().join("home").into()), None);

        let found = ExtractorRuntime::Dotnet.find_program(
            None,
            Some(root.path().join("empty").into()),
            &install_folders,
        );

        assert_eq!(found, Some(installed.clone()));
        assert_eq!(
            ExtractorRuntime::Dotnet.find_root(&installed),
            Some(root.path().join("home/.dotnet"))
        );
    }

    /// 指定的檔案不存在就算找不到，不會改用已安裝的
    #[test]
    fn a_variable_naming_no_file_finds_nothing_even_with_dotnet_installed() {
        let root = tempfile::tempdir().unwrap();
        let on_path = create_program(&root.path().join("bin"), "dotnet");
        let install_folders = vec![root.path().join("home/.dotnet")];
        let missing_program = root.path().join("missing/dotnet");

        create_program(&root.path().join("home/.dotnet"), "dotnet");

        let search_path: Option<OsString> = Some(root.path().join("bin").into());

        assert_eq!(
            ExtractorRuntime::Dotnet.find_program(
                Some(missing_program.into()),
                search_path.clone(),
                &install_folders
            ),
            None
        );
        assert_eq!(
            ExtractorRuntime::Dotnet.find_program(None, search_path, &install_folders),
            Some(on_path)
        );
    }

    fn create_program(folder: &Path, name: &str) -> PathBuf {
        let program = folder.join(name);

        std::fs::create_dir_all(folder).unwrap();
        std::fs::write(&program, "").unwrap();

        program
    }
}
