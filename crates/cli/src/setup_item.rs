use digua_core::ui_language::UiLanguage;

use crate::host_platform::HostPlatform;
use crate::version_number::VersionNumber;

pub const MINIMUM_DOTNET_SDK: VersionNumber = VersionNumber::new(8, 0, 100);
pub const MINIMUM_NODE: VersionNumber = VersionNumber::new(20, 0, 0);

/// `digua doctor` 列的每一樣東西：名字、拿來做什麼，和沒有時在各平台怎麼裝。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SetupItem {
    Git,
    DotnetSdk,
    Node,
    GitHubCli,
    GitLabCli,
    CacheFolder,
    Port,
    CsharpExtractor,
    TypescriptExtractor,
}

impl SetupItem {
    pub const ALL: [Self; 9] = [
        Self::Git,
        Self::DotnetSdk,
        Self::Node,
        Self::GitHubCli,
        Self::GitLabCli,
        Self::CacheFolder,
        Self::Port,
        Self::CsharpExtractor,
        Self::TypescriptExtractor,
    ];

    pub const fn id(self) -> &'static str {
        match self {
            Self::Git => "git",
            Self::DotnetSdk => "dotnet",
            Self::Node => "node",
            Self::GitHubCli => "gh",
            Self::GitLabCli => "glab",
            Self::CacheFolder => "cache",
            Self::Port => "port",
            Self::CsharpExtractor => "csharp-extractor",
            Self::TypescriptExtractor => "typescript-extractor",
        }
    }

    pub fn describe_name(self, language: UiLanguage) -> String {
        let name = match self {
            Self::Git => "git",
            Self::DotnetSdk => ".NET SDK",
            Self::Node => "Node.js",
            Self::GitHubCli => "GitHub CLI (gh)",
            Self::GitLabCli => "GitLab CLI (glab)",
            Self::CacheFolder => language.select("cache folder", "快取資料夾"),
            Self::Port => language.select("port", "port"),
            Self::CsharpExtractor => "C# extractor",
            Self::TypescriptExtractor => "TypeScript extractor",
        };

        name.to_owned()
    }

    pub fn describe_purpose(self, language: UiLanguage) -> String {
        match self {
            Self::Git => language.select(
                "Reads the repo and exports each revision; every analysis needs it.".to_owned(),
                "讀 repo、匯出每個版本，每次分析都要用。".to_owned(),
            ),
            Self::DotnetSdk => language.select(
                format!("Needed to analyze C# projects ({MINIMUM_DOTNET_SDK} or newer)."),
                format!("分析 C# 專案要用（{MINIMUM_DOTNET_SDK} 以上）。"),
            ),
            Self::Node => language.select(
                format!("Needed to analyze TypeScript and JavaScript projects ({MINIMUM_NODE} or newer)."),
                format!("分析 TypeScript、JavaScript 專案要用（{MINIMUM_NODE} 以上）。"),
            ),
            Self::GitHubCli => language.select(
                "Used when you paste a GitHub MR link or list a GitHub repo's MRs.".to_owned(),
                "貼 GitHub 的 MR 連結、列出 GitHub repo 的 MR 時會用到。".to_owned(),
            ),
            Self::GitLabCli => language.select(
                "Used when you paste a GitLab MR link or list a GitLab repo's MRs.".to_owned(),
                "貼 GitLab 的 MR 連結、列出 GitLab repo 的 MR 時會用到。".to_owned(),
            ),
            Self::CacheFolder => language.select(
                "Reports are saved here.".to_owned(),
                "報告存在這裡。".to_owned(),
            ),
            Self::Port => language.select(
                "digua serve opens the start page on this port.".to_owned(),
                "digua serve 在這個 port 開起始頁。".to_owned(),
            ),
            Self::CsharpExtractor => language.select(
                "Reads C# projects; runs on the .NET SDK.".to_owned(),
                "讀 C# 專案，靠 .NET SDK 執行。".to_owned(),
            ),
            Self::TypescriptExtractor => language.select(
                "Reads TypeScript and JavaScript projects; runs on Node.js.".to_owned(),
                "讀 TypeScript、JavaScript 專案，靠 Node.js 執行。".to_owned(),
            ),
        }
    }

    pub fn describe_hint(self, platform: HostPlatform, language: UiLanguage) -> String {
        match self {
            Self::Git => describe_install(language, "git", find_git_install(platform)),
            Self::DotnetSdk => describe_dotnet_hint(platform, language),
            Self::Node => describe_node_hint(platform, language),
            Self::GitHubCli => {
                describe_install(language, "GitHub CLI", find_github_install(platform))
            }
            Self::GitLabCli => {
                describe_install(language, "GitLab CLI", find_gitlab_install(platform))
            }
            Self::CacheFolder => language.select(
                "Make it writable, or set XDG_CACHE_HOME to a folder you can write.".to_owned(),
                "讓它可以寫入，或把 XDG_CACHE_HOME 設成一個可以寫的資料夾。".to_owned(),
            ),
            Self::Port => language.select(
                "Another program (maybe another digua serve) uses it; stop it, or run digua serve --port 0 to pick a free one.".to_owned(),
                "有別的程式（可能是另一個 digua serve）占用；把它關掉，或用 digua serve --port 0 讓系統挑一個空的。".to_owned(),
            ),
            Self::CsharpExtractor | Self::TypescriptExtractor => {
                describe_extractor_hint(self, language)
            }
        }
    }
}

fn describe_install(language: UiLanguage, name: &str, command: &str) -> String {
    language.select(
        format!("Install {name}: {command}"),
        format!("安裝 {name}：{command}"),
    )
}

fn describe_dotnet_hint(platform: HostPlatform, language: UiLanguage) -> String {
    let install = describe_install(language, ".NET SDK", find_dotnet_install(platform));

    language.select(
        format!("{install}; installed somewhere else, set DIGUA_DOTNET to the dotnet program."),
        format!("{install}；裝在別的地方的話，把 DIGUA_DOTNET 設成 dotnet 的完整路徑。"),
    )
}

fn describe_node_hint(platform: HostPlatform, language: UiLanguage) -> String {
    let install = describe_install(language, "Node.js", find_node_install(platform));

    language.select(
        format!("{install}; installed somewhere else, set DIGUA_NODE to the node program."),
        format!("{install}；裝在別的地方的話，把 DIGUA_NODE 設成 node 的完整路徑。"),
    )
}

fn describe_extractor_hint(item: SetupItem, language: UiLanguage) -> String {
    let variable = if item == SetupItem::CsharpExtractor {
        "DIGUA_CSHARP_EXTRACTOR"
    } else {
        "DIGUA_TYPESCRIPT_EXTRACTOR"
    };

    language.select(
        format!("The extractor/ folder should sit next to digua. Reinstall digua (or run digua self-update), or set {variable} to the file."),
        format!("extractor/ 資料夾應該跟 digua 放在一起。重新安裝 digua（或跑 digua self-update），或把 {variable} 設成那個檔案。"),
    )
}

const fn find_git_install(platform: HostPlatform) -> &'static str {
    match platform {
        HostPlatform::Linux => "sudo apt install git (or your distribution's package manager)",
        HostPlatform::Macos => "xcode-select --install, or brew install git",
        HostPlatform::Windows => "winget install --id Git.Git -e",
    }
}

const fn find_dotnet_install(platform: HostPlatform) -> &'static str {
    match platform {
        HostPlatform::Linux => "https://learn.microsoft.com/dotnet/core/install/linux",
        HostPlatform::Macos => {
            "brew install --cask dotnet-sdk, or https://dotnet.microsoft.com/download"
        }
        HostPlatform::Windows => "winget install Microsoft.DotNet.SDK.8",
    }
}

const fn find_node_install(platform: HostPlatform) -> &'static str {
    match platform {
        HostPlatform::Linux => "https://nodejs.org/en/download",
        HostPlatform::Macos => "brew install node, or https://nodejs.org/en/download",
        HostPlatform::Windows => "winget install OpenJS.NodeJS.LTS",
    }
}

const fn find_github_install(platform: HostPlatform) -> &'static str {
    match platform {
        HostPlatform::Linux => "https://github.com/cli/cli#installation",
        HostPlatform::Macos => "brew install gh",
        HostPlatform::Windows => "winget install --id GitHub.cli",
    }
}

const fn find_gitlab_install(platform: HostPlatform) -> &'static str {
    match platform {
        HostPlatform::Linux => "https://gitlab.com/gitlab-org/cli#installation",
        HostPlatform::Macos => "brew install glab",
        HostPlatform::Windows => "winget install glab.glab",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_platform_gets_its_own_install_command() {
        let windows = SetupItem::Node.describe_hint(HostPlatform::Windows, UiLanguage::English);
        let macos = SetupItem::Node.describe_hint(HostPlatform::Macos, UiLanguage::English);

        assert!(
            windows.contains("winget install OpenJS.NodeJS.LTS"),
            "{windows}"
        );
        assert!(macos.contains("brew install node"), "{macos}");
        assert!(!macos.contains("winget"), "{macos}");
    }

    #[test]
    fn the_purpose_names_the_minimum_version_in_the_terminal_language() {
        let chinese = SetupItem::DotnetSdk.describe_purpose(UiLanguage::Chinese);
        let english = SetupItem::Node.describe_purpose(UiLanguage::English);

        assert_eq!(chinese, "分析 C# 專案要用（8.0.100 以上）。");
        assert_eq!(
            english,
            "Needed to analyze TypeScript and JavaScript projects (20.0.0 or newer)."
        );
    }
}
