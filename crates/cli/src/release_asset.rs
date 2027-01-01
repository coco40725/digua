use std::path::Path;
use std::process::{Command, Stdio};

pub const RELEASE_URL_VARIABLE: &str = "DIGUA_RELEASE_URL";
pub const DEFAULT_RELEASE_URL: &str = "https://github.com/coco40725/digua/releases/latest/download";
pub const CHECKSUM_FILE: &str = "SHA256SUMS";
pub const VERSION_FILE: &str = "VERSION";

/// GitHub release 上給這個平台的檔案：壓縮檔叫什麼、從哪個網址下載。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReleaseAsset {
    pub base_url: String,
    pub archive_name: &'static str,
}

impl ReleaseAsset {
    pub fn locate(configured_url: Option<String>) -> Result<Self, String> {
        let archive_name = find_archive_name().ok_or_else(|| {
            format!(
                "there is no digua release for {} on {}",
                std::env::consts::OS,
                std::env::consts::ARCH
            )
        })?;
        let base_url = configured_url
            .filter(|url| !url.trim().is_empty())
            .unwrap_or_else(|| DEFAULT_RELEASE_URL.to_owned());

        Ok(Self {
            base_url: base_url.trim_end_matches('/').to_owned(),
            archive_name,
        })
    }

    pub fn format_url(&self, file_name: &str) -> String {
        format!("{}/{file_name}", self.base_url)
    }

    pub fn fetch(&self, file_name: &str, destination: &Path) -> Result<(), String> {
        let url = self.format_url(file_name);
        let status = Command::new("curl")
            .args([
                "--fail",
                "--silent",
                "--show-error",
                "--location",
                "--output",
            ])
            .arg(destination)
            .arg(&url)
            .stdin(Stdio::null())
            .status()
            .map_err(|error| {
                format!("curl could not start, so {url} was not downloaded: {error}")
            })?;

        if status.success() {
            Ok(())
        } else {
            Err(format!("{url} could not be downloaded ({status})"))
        }
    }
}

pub const fn find_archive_name() -> Option<&'static str> {
    match (
        std::env::consts::OS.as_bytes(),
        std::env::consts::ARCH.as_bytes(),
    ) {
        (b"linux", b"x86_64") => Some("digua-linux-x64.tar.gz"),
        (b"linux", b"aarch64") => Some("digua-linux-arm64.tar.gz"),
        (b"macos", b"x86_64") => Some("digua-macos-x64.tar.gz"),
        (b"macos", b"aarch64") => Some("digua-macos-arm64.tar.gz"),
        (b"windows", b"x86_64") => Some("digua-windows-x64.zip"),
        _ => None,
    }
}

/// 功能：更新 digua
/// 規則：可以改從別的網址下載
#[cfg(test)]
mod download_source_tests {
    use super::*;

    /// 設了網址就從那裡下載，留空就用 GitHub
    #[test]
    fn a_configured_url_replaces_the_github_one_without_its_trailing_slash() {
        let configured = ReleaseAsset::locate(Some("file:///tmp/release/".to_owned())).unwrap();
        let fallback = ReleaseAsset::locate(Some("  ".to_owned())).unwrap();

        assert_eq!(
            configured.format_url("VERSION"),
            "file:///tmp/release/VERSION"
        );
        assert_eq!(
            fallback.format_url("SHA256SUMS"),
            format!("{DEFAULT_RELEASE_URL}/SHA256SUMS")
        );
    }
}
