use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use digua_core::ui_language::UiLanguage;

use crate::extractor_paths::ExtractorPaths;
use crate::host_platform::HostPlatform;
use crate::runner::{ExtractorRuntime, find_missing_root};
use crate::setup_check::SetupCheck;
use crate::setup_item::SetupItem;
use crate::user_dirs::UserDirs;
use crate::version_number::VersionNumber;

const LISTEN_HOST: &str = "127.0.0.1";

/// 實際去找這台電腦的 git、.NET SDK、Node、快取資料夾、port 和 extractor，交出每一項找到什麼。
pub struct SetupProbe {
    platform: HostPlatform,
    language: UiLanguage,
    port: Option<u16>,
}

struct Finding {
    available: bool,
    found: Option<String>,
}

impl SetupProbe {
    pub fn new(language: UiLanguage, port: Option<u16>) -> Self {
        Self {
            platform: HostPlatform::detect(),
            language,
            port,
        }
    }

    pub fn run(&self) -> Vec<SetupCheck> {
        SetupItem::ALL
            .iter()
            .filter(|item| **item != SetupItem::Port || self.port.is_some())
            .map(|item| self.inspect(*item))
            .collect()
    }

    fn inspect(&self, item: SetupItem) -> SetupCheck {
        let finding = match item {
            SetupItem::Git => find_program_version("git"),
            SetupItem::DotnetSdk => self.inspect_dotnet(),
            SetupItem::Node => self.inspect_node(),
            SetupItem::CacheFolder => inspect_cache(),
            SetupItem::Port => self.inspect_port(),
            SetupItem::CsharpExtractor | SetupItem::TypescriptExtractor => inspect_extractor(item),
        };

        SetupCheck {
            id: item.id(),
            name: item.describe_name(self.language),
            available: finding.available,
            found: finding.found,
            purpose: item.describe_purpose(self.language),
            hint: (!finding.available).then(|| item.describe_hint(self.platform, self.language)),
        }
    }

    fn inspect_dotnet(&self) -> Finding {
        let Some(program) = ExtractorRuntime::Dotnet.locate() else {
            return Finding::create_missing();
        };
        let sdk_listing = run_program(&program, "--list-sdks", Some(ExtractorRuntime::Dotnet))
            .unwrap_or_default();
        let newest = find_newest_sdk(&sdk_listing);

        describe_sdk(newest, &program, self.language)
    }

    fn inspect_node(&self) -> Finding {
        let Some(program) = ExtractorRuntime::Node.locate() else {
            return Finding::create_missing();
        };
        let reported = run_program(&program, "--version", None).unwrap_or_default();
        let version = VersionNumber::parse(&reported);

        describe_program(version, &program, self.language)
    }

    fn inspect_port(&self) -> Finding {
        let port = self.port.unwrap_or_default();
        let available = TcpListener::bind((LISTEN_HOST, port)).is_ok();
        let state = if available {
            self.language.select("free", "可以用")
        } else {
            self.language.select("in use", "被占用")
        };

        Finding {
            available,
            found: Some(format!("{port} {state}")),
        }
    }
}

impl Finding {
    const fn create_missing() -> Self {
        Self {
            available: false,
            found: None,
        }
    }
}

pub fn find_newest_sdk(sdk_listing: &str) -> Option<VersionNumber> {
    sdk_listing
        .lines()
        .filter_map(|line| line.split_whitespace().next())
        .filter_map(VersionNumber::parse)
        .max()
}

fn describe_sdk(newest: Option<VersionNumber>, program: &Path, language: UiLanguage) -> Finding {
    let location = program.display();

    match newest {
        Some(sdk_version) => Finding {
            available: true,
            found: Some(format!("{sdk_version} ({location})")),
        },
        None => Finding {
            available: false,
            found: Some(language.select(
                format!("{location} (runtime only, no SDK)"),
                format!("{location}（只有 runtime，沒有 SDK）"),
            )),
        },
    }
}

fn describe_program(
    version: Option<VersionNumber>,
    program: &Path,
    language: UiLanguage,
) -> Finding {
    let location = program.display();
    let found = version.map_or_else(
        || {
            language.select(
                format!("{location} (version unknown)"),
                format!("{location}（讀不到版本）"),
            )
        },
        |program_version| format!("{program_version} ({location})"),
    );

    Finding {
        available: true,
        found: Some(found),
    }
}

fn find_program_version(program: &str) -> Finding {
    let reported = run_program(Path::new(program), "--version", None);
    let first_line = reported.and_then(|text| text.lines().next().map(str::to_owned));

    Finding {
        available: first_line.is_some(),
        found: first_line,
    }
}

fn run_program(
    program: &Path,
    argument: &str,
    runtime: Option<ExtractorRuntime>,
) -> Option<String> {
    let program_text = program.display().to_string();
    let missing_root =
        runtime.and_then(|extractor_runtime| find_missing_root(extractor_runtime, &program_text));
    let mut command = Command::new(program);

    if let Some(root_folder) = missing_root {
        command.env("DOTNET_ROOT", root_folder);
    }

    let output = command
        .arg(argument)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()?;

    output
        .status
        .success()
        .then(|| String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

fn inspect_cache() -> Finding {
    let writable = UserDirs::load().and_then(|user_dirs| ensure_writable(&user_dirs.cache));

    match writable {
        Ok(cache) => Finding {
            available: true,
            found: Some(cache.display().to_string()),
        },
        Err(message) => Finding {
            available: false,
            found: Some(message),
        },
    }
}

fn ensure_writable(folder: &Path) -> Result<PathBuf, String> {
    let describe_failure =
        |error: std::io::Error| format!("{} is not writable: {error}", folder.display());

    std::fs::create_dir_all(folder).map_err(describe_failure)?;
    tempfile::NamedTempFile::new_in(folder).map_err(describe_failure)?;

    Ok(folder.to_path_buf())
}

fn inspect_extractor(item: SetupItem) -> Finding {
    let executable = std::env::current_exe().unwrap_or_default();
    let located = ExtractorPaths::locate(&executable, ExtractorPaths::read_overrides());
    let extractor = if item == SetupItem::CsharpExtractor {
        located.csharp
    } else {
        located.typescript
    };
    let existing = extractor.filter(|path| path.is_file());

    Finding {
        available: existing.is_some(),
        found: existing.map(|path| path.display().to_string()),
    }
}

/// 功能：檢查分析環境
/// 規則：.NET 要有 SDK 才算找到，並顯示最新的版本
#[cfg(test)]
mod dotnet_sdks_tests {
    use super::*;

    /// 只有 runtime 算找不到，並寫明「只有 runtime，沒有 SDK」
    #[test]
    fn a_dotnet_without_any_sdk_counts_as_not_found() {
        let runtime_only = describe_sdk(None, Path::new("dotnet"), UiLanguage::Chinese);
        let with_sdk = describe_sdk(
            Some(VersionNumber::new(8, 0, 404)),
            Path::new("dotnet"),
            UiLanguage::Chinese,
        );

        assert!(!runtime_only.available);
        assert_eq!(
            runtime_only.found.as_deref(),
            Some("dotnet（只有 runtime，沒有 SDK）")
        );
        assert!(with_sdk.available);
    }

    /// 裝了 6.0.428、8.0.404、8.0.110，顯示 8.0.404
    #[test]
    fn the_newest_sdk_is_read_from_the_listing() {
        let sdk_listing = "6.0.428 [/usr/share/dotnet/sdk]\n8.0.404 [/usr/share/dotnet/sdk]\n8.0.110 [/usr/share/dotnet/sdk]\n";

        assert_eq!(
            find_newest_sdk(sdk_listing),
            Some(VersionNumber::new(8, 0, 404))
        );
        assert_eq!(find_newest_sdk(""), None);
    }
}

/// 功能：檢查分析環境
/// 規則：工具版本太舊也照實列出，不判斷能不能用
#[cfg(test)]
mod old_tools_tests {
    use super::*;

    /// Node 18.19.0 列為找到
    #[test]
    fn an_old_version_is_listed_as_found_without_a_verdict() {
        let finding = describe_program(
            Some(VersionNumber::new(18, 19, 0)),
            Path::new("/usr/bin/node"),
            UiLanguage::English,
        );

        assert!(finding.available);
        assert_eq!(finding.found.as_deref(), Some("18.19.0 (/usr/bin/node)"));
    }
}
