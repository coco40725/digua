use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use clap::Args;
use digua_core::ui_language::UiLanguage;

use crate::checksum_list::ChecksumList;
use crate::install_swap::InstallSwap;
use crate::release_asset::{CHECKSUM_FILE, RELEASE_URL_VARIABLE, ReleaseAsset, VERSION_FILE};
use crate::version_number::VersionNumber;

const STAGING_PREFIX: &str = ".digua-update-";
const EXTRACTOR_FOLDER: &str = "extractor";
const UNPACKED_FOLDER: &str = "unpacked";

/// `digua self-update`: download the latest release for this platform, verify it and replace this install.
#[derive(Args)]
pub struct SelfUpdateCommand {
    /// Only report whether a newer release exists.
    #[arg(long)]
    check: bool,
}

impl SelfUpdateCommand {
    pub fn run(&self, language: UiLanguage) -> Result<(String, u8), String> {
        let asset = ReleaseAsset::locate(std::env::var(RELEASE_URL_VARIABLE).ok())?;
        let current = parse_current_version()?;
        let install_folder = locate_install_folder()?;
        let latest = load_latest_version(&asset)?;

        if latest <= current {
            return Ok((describe_current(current, language), 0));
        }

        if self.check {
            return Ok((describe_available(current, latest, language), 0));
        }

        let workspace = tempfile::Builder::new()
            .prefix(STAGING_PREFIX)
            .tempdir_in(&install_folder)
            .map_err(|error| describe_unwritable(&install_folder, &error))?;

        InstallSwap::remove_leftovers(&install_folder);
        replace_install(&asset, workspace.path(), &install_folder)?;

        Ok((
            describe_updated((current, latest), &install_folder, language),
            0,
        ))
    }
}

fn parse_current_version() -> Result<VersionNumber, String> {
    VersionNumber::parse(env!("CARGO_PKG_VERSION"))
        .ok_or_else(|| "this digua has no readable version".to_owned())
}

fn locate_install_folder() -> Result<PathBuf, String> {
    let executable = std::env::current_exe()
        .and_then(std::fs::canonicalize)
        .map_err(|error| format!("the digua executable could not be located: {error}"))?;
    let install_folder = executable
        .parent()
        .map(Path::to_path_buf)
        .ok_or_else(|| format!("{} has no folder", executable.display()))?;

    if !install_folder.join(EXTRACTOR_FOLDER).is_dir() {
        return Err(format!(
            "{} does not look like an installed release (no {EXTRACTOR_FOLDER}/ next to digua); install with install.sh or install.ps1 instead",
            install_folder.display()
        ));
    }

    Ok(install_folder)
}

fn load_latest_version(asset: &ReleaseAsset) -> Result<VersionNumber, String> {
    let workspace = tempfile::tempdir().map_err(|error| format!("no temporary folder: {error}"))?;
    let version_path = workspace.path().join(VERSION_FILE);

    asset.fetch(VERSION_FILE, &version_path)?;

    let version_text = std::fs::read_to_string(&version_path)
        .map_err(|error| format!("{VERSION_FILE} could not be read: {error}"))?;

    VersionNumber::parse(&version_text).ok_or_else(|| {
        format!(
            "{VERSION_FILE} says {:?}, not a version",
            version_text.trim()
        )
    })
}

fn replace_install(
    asset: &ReleaseAsset,
    workspace: &Path,
    install_folder: &Path,
) -> Result<(), String> {
    let archive = workspace.join(asset.archive_name);
    let checksum_path = workspace.join(CHECKSUM_FILE);
    let unpacked = workspace.join(UNPACKED_FOLDER);

    asset.fetch(asset.archive_name, &archive)?;
    asset.fetch(CHECKSUM_FILE, &checksum_path)?;

    let checksum_text = std::fs::read_to_string(&checksum_path)
        .map_err(|error| format!("{CHECKSUM_FILE} could not be read: {error}"))?;

    ChecksumList::parse(&checksum_text).ensure_matches(asset.archive_name, &archive)?;
    extract_archive(&archive, &unpacked)?;
    ensure_executable_inside(&unpacked, asset.archive_name)?;

    InstallSwap::apply(install_folder, &unpacked)
}

fn extract_archive(archive: &Path, destination: &Path) -> Result<(), String> {
    std::fs::create_dir_all(destination)
        .map_err(|error| describe_unwritable(destination, &error))?;

    let status = Command::new("tar")
        .arg("-xf")
        .arg(archive)
        .arg("-C")
        .arg(destination)
        .stdin(Stdio::null())
        .status()
        .map_err(|error| format!("tar could not start: {error}"))?;

    if status.success() {
        Ok(())
    } else {
        Err(format!(
            "{} could not be unpacked ({status})",
            archive.display()
        ))
    }
}

fn ensure_executable_inside(unpacked: &Path, archive_name: &str) -> Result<(), String> {
    let executable_name = format!("digua{}", std::env::consts::EXE_SUFFIX);
    let executable = unpacked.join(&executable_name);

    if !executable.is_file() {
        return Err(format!("{archive_name} has no {executable_name}"));
    }

    mark_executable(&executable).map_err(|error| {
        format!(
            "{} could not be made runnable: {error}",
            executable.display()
        )
    })
}

#[cfg(unix)]
fn mark_executable(executable: &Path) -> std::io::Result<()> {
    use std::os::unix::fs::PermissionsExt;

    std::fs::set_permissions(executable, std::fs::Permissions::from_mode(0o755))
}

#[cfg(not(unix))]
fn mark_executable(executable: &Path) -> std::io::Result<()> {
    std::fs::metadata(executable).map(|_| ())
}

fn describe_unwritable(folder: &Path, error: &std::io::Error) -> String {
    format!(
        "{} is not writable, so digua cannot update itself there: {error}",
        folder.display()
    )
}

fn describe_current(current: VersionNumber, language: UiLanguage) -> String {
    language.select(
        format!("digua {current} is the latest release."),
        format!("digua {current} 已經是最新版。"),
    )
}

fn describe_available(
    current: VersionNumber,
    latest: VersionNumber,
    language: UiLanguage,
) -> String {
    language.select(
        format!("digua {current} → {latest} is available; run digua self-update to install it."),
        format!("有新版 digua {current} → {latest}，跑 digua self-update 就會更新。"),
    )
}

fn describe_updated(
    (current, latest): (VersionNumber, VersionNumber),
    install_folder: &Path,
    language: UiLanguage,
) -> String {
    let folder = install_folder.display();

    language.select(
        format!("digua {current} → {latest} ({folder}). Restart digua serve to use it."),
        format!("digua {current} → {latest}（{folder}）。重新開 digua serve 就會用新版。"),
    )
}
