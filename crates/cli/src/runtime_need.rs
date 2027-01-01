use std::path::PathBuf;

use digua_core::ui_language::UiLanguage;

use crate::host_platform::HostPlatform;
use crate::runner::ExtractorRuntime;
use crate::setup_item::SetupItem;

const CSHARP_PROJECT_SUFFIX: &str = ".csproj";
const CSHARP_SKIPPED_FOLDERS: [&str; 3] = ["bin", "obj", "node_modules"];
const TYPESCRIPT_PROJECT_FILES: [&str; 3] = ["tsconfig.json", "jsconfig.json", "package.json"];
const TYPESCRIPT_SKIPPED_FOLDERS: [&str; 8] = [
    "node_modules",
    "dist",
    "build",
    "out",
    "coverage",
    "bin",
    "obj",
    "target",
];

/// 這個 repo 為什麼要用某個執行程式：哪一個檔案說它有 C# 或 TypeScript 專案。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RuntimeNeed {
    pub runtime: ExtractorRuntime,
    pub evidence: String,
}

impl RuntimeNeed {
    pub fn find(runtime: ExtractorRuntime, tracked_paths: &[String]) -> Option<Self> {
        let evidence = tracked_paths
            .iter()
            .find(|tracked_path| is_project_file(runtime, tracked_path))?;

        Some(Self {
            runtime,
            evidence: evidence.clone(),
        })
    }

    pub fn describe_missing(&self, (platform, language): (HostPlatform, UiLanguage)) -> String {
        let item = to_setup_item(self.runtime);
        let name = item.describe_name(language);
        let projects = describe_projects(self.runtime, language);
        let evidence = &self.evidence;
        let hint = item.describe_hint(platform, language);

        language.select(
            format!("{name} was not found, and this repo needs it: it has {projects} ({evidence}).\n{hint}"),
            format!("找不到 {name}，這個 repo 需要它：裡面有{projects}（{evidence}）。\n{hint}"),
        )
    }
}

pub type BrokenSettingFinder = dyn Fn(ExtractorRuntime) -> Option<PathBuf>;

pub fn select_extractors(
    extractors: Vec<(ExtractorRuntime, PathBuf)>,
    tracked_paths: &[String],
    (is_located, find_broken_setting): (&dyn Fn(ExtractorRuntime) -> bool, &BrokenSettingFinder),
    host: (HostPlatform, UiLanguage),
) -> Result<Vec<(ExtractorRuntime, PathBuf)>, String> {
    let (runnable, unrunnable): (Vec<_>, Vec<_>) = extractors
        .into_iter()
        .partition(|(runtime, _)| is_located(*runtime));
    let missing_needs: Vec<RuntimeNeed> = unrunnable
        .iter()
        .filter_map(|(runtime, _)| RuntimeNeed::find(*runtime, tracked_paths))
        .collect();

    if !missing_needs.is_empty() {
        return Err(describe_all(&missing_needs, find_broken_setting, host));
    }

    if runnable.is_empty() {
        return Err(describe_unrunnable(&unrunnable, find_broken_setting, host));
    }

    Ok(runnable)
}

fn describe_all(
    missing_needs: &[RuntimeNeed],
    find_broken_setting: &BrokenSettingFinder,
    host: (HostPlatform, UiLanguage),
) -> String {
    let messages: Vec<String> = missing_needs
        .iter()
        .map(|need| {
            let message = need.describe_missing(host);

            add_broken_setting(message, need.runtime, find_broken_setting, host.1)
        })
        .collect();

    messages.join("\n\n")
}

fn describe_unrunnable(
    unrunnable: &[(ExtractorRuntime, PathBuf)],
    find_broken_setting: &BrokenSettingFinder,
    (platform, language): (HostPlatform, UiLanguage),
) -> String {
    let messages: Vec<String> = unrunnable
        .iter()
        .map(|(runtime, _)| {
            let item = to_setup_item(*runtime);
            let name = item.describe_name(language);
            let purpose = item.describe_purpose(language);
            let hint = item.describe_hint(platform, language);

            let message = language.select(
                format!("{name} was not found. {purpose}\n{hint}"),
                format!("找不到 {name}。{purpose}\n{hint}"),
            );

            add_broken_setting(message, *runtime, find_broken_setting, language)
        })
        .collect();

    messages.join("\n\n")
}

fn add_broken_setting(
    message: String,
    runtime: ExtractorRuntime,
    find_broken_setting: &BrokenSettingFinder,
    language: UiLanguage,
) -> String {
    let Some(configured_program) = find_broken_setting(runtime) else {
        return message;
    };
    let variable = runtime.variable();
    let shown_program = configured_program.display();
    let explanation = language.select(
        format!("{variable} is set to {shown_program}, but there is no such file."),
        format!("{variable} 設成 {shown_program}，但那裡沒有這個檔案。"),
    );

    format!("{message}\n{explanation}")
}

const fn to_setup_item(runtime: ExtractorRuntime) -> SetupItem {
    match runtime {
        ExtractorRuntime::Dotnet => SetupItem::DotnetSdk,
        ExtractorRuntime::Node => SetupItem::Node,
    }
}

fn describe_projects(runtime: ExtractorRuntime, language: UiLanguage) -> &'static str {
    match runtime {
        ExtractorRuntime::Dotnet => language.select("C# projects", " C# 專案"),
        ExtractorRuntime::Node => language.select(
            "TypeScript or JavaScript projects",
            " TypeScript／JavaScript 專案",
        ),
    }
}

fn is_project_file(runtime: ExtractorRuntime, tracked_path: &str) -> bool {
    let mut segments: Vec<&str> = tracked_path.split('/').collect();
    let file_name = segments.pop().unwrap_or_default();

    match runtime {
        ExtractorRuntime::Dotnet => {
            file_name.ends_with(CSHARP_PROJECT_SUFFIX)
                && !segments
                    .iter()
                    .any(|folder| CSHARP_SKIPPED_FOLDERS.contains(folder))
        }
        ExtractorRuntime::Node => {
            TYPESCRIPT_PROJECT_FILES.contains(&file_name)
                && !segments
                    .iter()
                    .any(|folder| is_skipped_source_folder(folder))
        }
    }
}

fn is_skipped_source_folder(folder: &str) -> bool {
    folder.starts_with('.') || TYPESCRIPT_SKIPPED_FOLDERS.contains(&folder)
}

#[cfg(test)]
const ENGLISH_LINUX: (HostPlatform, UiLanguage) = (HostPlatform::Linux, UiLanguage::English);

#[cfg(test)]
fn list_paths(paths: &[&str]) -> Vec<String> {
    paths.iter().map(|path| (*path).to_owned()).collect()
}

#[cfg(test)]
fn find_no_broken_setting(_runtime: ExtractorRuntime) -> Option<PathBuf> {
    None
}

#[cfg(test)]
fn create_extractors() -> Vec<(ExtractorRuntime, PathBuf)> {
    vec![
        (ExtractorRuntime::Dotnet, PathBuf::from("csharp.dll")),
        (ExtractorRuntime::Node, PathBuf::from("typescript.cjs")),
    ]
}

/// 功能：執行和取消分析
/// 規則：repo 需要的 .NET 或 Node 找不到時，還沒開始讀就停下來，並說怎麼安裝
#[cfg(test)]
mod missing_runtimes_tests {
    use super::*;

    /// 訊息附安裝網址，也說裝在別處時可以設 `DIGUA_DOTNET`
    #[test]
    fn a_missing_runtime_the_repo_needs_stops_the_analysis_with_the_install_hint() {
        let tracked_paths = list_paths(&["src/Shop/Shop.csproj", "web/package.json"]);
        let only_node = |runtime| runtime == ExtractorRuntime::Node;

        let message = select_extractors(
            create_extractors(),
            &tracked_paths,
            (&only_node, &find_no_broken_setting),
            ENGLISH_LINUX,
        )
        .unwrap_err();

        assert_eq!(
            message,
            ".NET SDK was not found, and this repo needs it: it has C# projects (src/Shop/Shop.csproj).\nInstall .NET SDK: https://learn.microsoft.com/dotnet/core/install/linux; installed somewhere else, set DIGUA_DOTNET to the dotnet program."
        );
    }

    /// .NET 和 Node 都沒有，就分別說明
    #[test]
    fn with_no_runtime_at_all_the_analysis_names_each_missing_one() {
        let no_runtime = |_| false;

        let message = select_extractors(
            create_extractors(),
            &list_paths(&["src/order.ts"]),
            (&no_runtime, &find_no_broken_setting),
            (HostPlatform::Linux, UiLanguage::Chinese),
        )
        .unwrap_err();

        assert!(
            message.starts_with(
                "找不到 .NET SDK。分析 C# 專案要用（8.0.100 以上）。\n安裝 .NET SDK："
            ),
            "{message}"
        );
        assert!(message.contains("\n\n找不到 Node.js。"), "{message}");
    }

    /// `DIGUA_DOTNET` 指到不存在的檔案，訊息會點出來
    #[test]
    fn a_variable_naming_no_file_is_called_out_under_the_install_hint() {
        let tracked_paths = list_paths(&["src/Shop/Shop.csproj"]);
        let only_node = |runtime| runtime == ExtractorRuntime::Node;
        let find_broken_dotnet = |runtime| {
            (runtime == ExtractorRuntime::Dotnet).then(|| PathBuf::from("/opt/dotnet/dotnet"))
        };

        let message = select_extractors(
            create_extractors(),
            &tracked_paths,
            (&only_node, &find_broken_dotnet),
            (HostPlatform::Linux, UiLanguage::Chinese),
        )
        .unwrap_err();

        assert!(
            message.starts_with("找不到 .NET SDK，這個 repo 需要它："),
            "{message}"
        );
        assert!(
            message.ends_with("\nDIGUA_DOTNET 設成 /opt/dotnet/dotnet，但那裡沒有這個檔案。"),
            "{message}"
        );
    }
}

/// 功能：執行和取消分析
/// 規則：repo 用不到的語言，缺工具也照樣分析
#[cfg(test)]
mod unneeded_languages_tests {
    use super::*;

    /// 只有 `web/package.json` 的 repo 缺 .NET，只用 Node 讀 TypeScript
    #[test]
    fn a_missing_runtime_the_repo_does_not_need_is_left_out() {
        let tracked_paths = list_paths(&["web/package.json"]);
        let only_node = |runtime| runtime == ExtractorRuntime::Node;

        let selected = select_extractors(
            create_extractors(),
            &tracked_paths,
            (&only_node, &find_no_broken_setting),
            ENGLISH_LINUX,
        )
        .unwrap();

        assert_eq!(
            selected,
            [(ExtractorRuntime::Node, PathBuf::from("typescript.cjs"))]
        );
    }

    /// 工具都在的話，沒有專案檔也兩種都跑
    #[test]
    fn found_runtimes_run_even_when_no_project_file_is_tracked() {
        let tracked_paths = list_paths(&["src/order.ts"]);
        let every_runtime = |_| true;

        let selected = select_extractors(
            create_extractors(),
            &tracked_paths,
            (&every_runtime, &find_no_broken_setting),
            ENGLISH_LINUX,
        )
        .unwrap();

        assert_eq!(selected, create_extractors());
    }

    /// `bin`、`node_modules`、`.cache` 裡的專案檔不算
    #[test]
    fn project_files_in_build_output_or_dependencies_do_not_count() {
        let tracked_paths = list_paths(&[
            "tools/bin/Old.csproj",
            "web/node_modules/left-pad/package.json",
            "web/.cache/package.json",
            "README.md",
        ]);
        let counted_paths = list_paths(&["src/Shop/Shop.csproj", "web/package.json"]);

        assert_eq!(
            RuntimeNeed::find(ExtractorRuntime::Dotnet, &tracked_paths),
            None
        );
        assert_eq!(
            RuntimeNeed::find(ExtractorRuntime::Node, &tracked_paths),
            None
        );
        assert_eq!(
            RuntimeNeed::find(ExtractorRuntime::Dotnet, &counted_paths).map(|need| need.evidence),
            Some("src/Shop/Shop.csproj".to_owned())
        );
        assert_eq!(
            RuntimeNeed::find(ExtractorRuntime::Node, &counted_paths).map(|need| need.evidence),
            Some("web/package.json".to_owned())
        );
    }
}
