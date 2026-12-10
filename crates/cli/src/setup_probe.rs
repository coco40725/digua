use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use digua_core::ui_language::UiLanguage;

use crate::extractor_paths::ExtractorPaths;
use crate::host_platform::HostPlatform;
use crate::runner::{ExtractorRuntime, find_missing_root};
use crate::setup_check::SetupCheck;
use crate::setup_item::{MINIMUM_DOTNET_SDK, MINIMUM_NODE, SetupItem};
use crate::user_dirs::UserDirs;
use crate::version_number::VersionNumber;

const LISTEN_HOST: &str = "127.0.0.1";

/// 實際去查這台電腦的 git、.NET SDK、Node、gh、glab、快取資料夾、port 和 extractor，交出每一項的結果。
pub struct SetupProbe {
    platform: HostPlatform,
    language: UiLanguage,
    port: Option<u16>,
}

struct Finding {
    passed: bool,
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
            SetupItem::GitHubCli => find_program_version("gh"),
            SetupItem::GitLabCli => find_program_version("glab"),
            SetupItem::DotnetSdk => self.inspect_dotnet(),
            SetupItem::Node => self.inspect_node(),
            SetupItem::CacheFolder => inspect_cache(),
            SetupItem::Port => self.inspect_port(),
            SetupItem::CsharpExtractor | SetupItem::TypescriptExtractor => inspect_extractor(item),
        };

        SetupCheck {
            id: item.id(),
            name: item.describe_name(self.language),
            required: item.is_required(),
            passed: finding.passed,
            found: finding.found,
            hint: (!finding.passed).then(|| item.describe_fix(self.platform, self.language)),
        }
    }

    fn inspect_dotnet(&self) -> Finding {
        let Some(program) = ExtractorRuntime::Dotnet.locate() else {
            return Finding::create_missing();
        };
        let sdk_listing = run_program(&program, "--list-sdks", Some(ExtractorRuntime::Dotnet))
            .unwrap_or_default();
        let newest = find_newest_sdk(&sdk_listing);

        inspect_version(newest, MINIMUM_DOTNET_SDK, &program, self.language)
    }

    fn inspect_node(&self) -> Finding {
        let Some(program) = ExtractorRuntime::Node.locate() else {
            return Finding::create_missing();
        };
        let reported = run_program(&program, "--version", None).unwrap_or_default();
        let version = VersionNumber::parse(&reported);

        inspect_version(version, MINIMUM_NODE, &program, self.language)
    }

    fn inspect_port(&self) -> Finding {
        let port = self.port.unwrap_or_default();
        let passed = TcpListener::bind((LISTEN_HOST, port)).is_ok();
        let state = if passed {
            self.language.select("free", "可以用")
        } else {
            self.language.select("in use", "被占用")
        };

        Finding {
            passed,
            found: Some(format!("{port} {state}")),
        }
    }
}

impl Finding {
    const fn create_missing() -> Self {
        Self {
            passed: false,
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

fn inspect_version(
    version: Option<VersionNumber>,
    minimum: VersionNumber,
    program: &Path,
    language: UiLanguage,
) -> Finding {
    let location = program.display();
    let Some(found_version) = version else {
        let unreadable = language.select(
            format!("{location} (version unknown)"),
            format!("{location}（讀不到版本）"),
        );

        return Finding {
            passed: false,
            found: Some(unreadable),
        };
    };
    let passed = found_version >= minimum;
    let found = if passed {
        format!("{found_version} ({location})")
    } else {
        language.select(
            format!("{found_version} ({location}), needs {minimum} or newer"),
            format!("{found_version}（{location}），要 {minimum} 以上"),
        )
    };

    Finding {
        passed,
        found: Some(found),
    }
}

fn find_program_version(program: &str) -> Finding {
    let reported = run_program(Path::new(program), "--version", None);
    let first_line = reported.and_then(|text| text.lines().next().map(str::to_owned));

    Finding {
        passed: first_line.is_some(),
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
            passed: true,
            found: Some(cache.display().to_string()),
        },
        Err(message) => Finding {
            passed: false,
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
        passed: existing.is_some(),
        found: existing.map(|path| path.display().to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_newest_sdk_is_read_from_the_listing() {
        let sdk_listing = "6.0.428 [/usr/share/dotnet/sdk]\n8.0.404 [/usr/share/dotnet/sdk]\n8.0.110 [/usr/share/dotnet/sdk]\n";

        assert_eq!(
            find_newest_sdk(sdk_listing),
            Some(VersionNumber::new(8, 0, 404))
        );
        assert_eq!(find_newest_sdk(""), None);
    }

    #[test]
    fn an_old_version_fails_and_says_what_is_needed() {
        let program = Path::new("/usr/bin/node");
        let old = inspect_version(
            Some(VersionNumber::new(18, 19, 0)),
            MINIMUM_NODE,
            program,
            UiLanguage::English,
        );
        let current = inspect_version(
            Some(VersionNumber::new(20, 0, 0)),
            MINIMUM_NODE,
            program,
            UiLanguage::English,
        );

        assert!(!old.passed);
        assert_eq!(
            old.found.as_deref(),
            Some("18.19.0 (/usr/bin/node), needs 20.0.0 or newer")
        );
        assert!(current.passed);
    }

    #[test]
    fn a_runtime_without_any_sdk_does_not_pass() {
        let finding = inspect_version(
            None,
            MINIMUM_DOTNET_SDK,
            Path::new("dotnet"),
            UiLanguage::Chinese,
        );

        assert!(!finding.passed);
        assert_eq!(finding.found.as_deref(), Some("dotnet（讀不到版本）"));
    }
}
