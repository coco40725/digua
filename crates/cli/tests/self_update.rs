#![allow(clippy::disallowed_methods, clippy::disallowed_types)]
#![cfg(unix)]

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

const NEW_DIGUA: &str = "#!/bin/sh\necho new digua\n";

struct FakeRelease {
    root: tempfile::TempDir,
}

impl FakeRelease {
    fn new() -> Result<Self, String> {
        let root = tempfile::tempdir().map_err(|error| error.to_string())?;
        let release = Self { root };

        release.install_current_digua()?;
        release.publish("99.0.0")?;

        Ok(release)
    }

    fn install_folder(&self) -> PathBuf {
        self.root.path().join("install")
    }

    fn release_folder(&self) -> PathBuf {
        self.root.path().join("release")
    }

    fn install_current_digua(&self) -> Result<(), String> {
        let extractor = self.install_folder().join("extractor");

        fs::create_dir_all(&extractor).map_err(|error| error.to_string())?;
        fs::write(extractor.join("old.dll"), "old").map_err(|error| error.to_string())?;

        fs::copy(
            env!("CARGO_BIN_EXE_digua"),
            self.install_folder().join("digua"),
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
    }

    fn publish(&self, version: &str) -> Result<(), String> {
        let contents = self.root.path().join("contents");
        let archive_name = find_archive_name();
        let archive = self.release_folder().join(archive_name);

        fs::create_dir_all(contents.join("extractor")).map_err(|error| error.to_string())?;
        fs::create_dir_all(self.release_folder()).map_err(|error| error.to_string())?;
        fs::write(contents.join("digua"), NEW_DIGUA).map_err(|error| error.to_string())?;
        fs::write(contents.join("extractor/new.dll"), "new").map_err(|error| error.to_string())?;
        run_tool(
            Command::new("tar")
                .arg("-czf")
                .arg(&archive)
                .arg("-C")
                .arg(&contents)
                .arg("."),
        )?;

        let digest = run_tool(Command::new("sha256sum").arg(&archive))
            .or_else(|_| run_tool(Command::new("shasum").args(["-a", "256"]).arg(&archive)))?;
        let digest_hex = digest.split_whitespace().next().unwrap_or_default();

        self.write_release_file("SHA256SUMS", &format!("{digest_hex}  {archive_name}\n"))?;

        self.write_release_file("VERSION", &format!("{version}\n"))
    }

    fn write_release_file(&self, name: &str, text: &str) -> Result<(), String> {
        fs::write(self.release_folder().join(name), text).map_err(|error| error.to_string())
    }

    fn run_update(&self, arguments: &[&str]) -> Result<Output, String> {
        Command::new(self.install_folder().join("digua"))
            .arg("self-update")
            .args(arguments)
            .env(
                "DIGUA_RELEASE_URL",
                format!("file://{}", self.release_folder().display()),
            )
            .env("LC_ALL", "C")
            .output()
            .map_err(|error| error.to_string())
    }
}

fn find_archive_name() -> &'static str {
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("macos", "aarch64") => "digua-macos-arm64.tar.gz",
        ("macos", _) => "digua-macos-x64.tar.gz",
        (_, "aarch64") => "digua-linux-arm64.tar.gz",
        _ => "digua-linux-x64.tar.gz",
    }
}

fn run_tool(command: &mut Command) -> Result<String, String> {
    let output = command.output().map_err(|error| error.to_string())?;

    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).into_owned())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).into_owned())
    }
}

fn list_names(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();

    names.sort();

    names
}

#[test]
fn a_newer_release_replaces_the_install_and_says_old_to_new() {
    let release = FakeRelease::new().unwrap();
    let output = release.run_update(&[]).unwrap();
    let stdout = String::from_utf8_lossy(&output.stdout);
    let installed = Command::new(release.install_folder().join("digua"))
        .output()
        .unwrap();

    assert_eq!(output.status.code(), Some(0), "{output:?}");
    assert!(
        stdout.starts_with(&format!("digua {} → 99.0.0", env!("CARGO_PKG_VERSION"))),
        "{stdout}"
    );
    assert_eq!(String::from_utf8_lossy(&installed.stdout), "new digua\n");
    assert_eq!(
        list_names(&release.install_folder()),
        ["digua", "extractor"]
    );
    assert_eq!(
        list_names(&release.install_folder().join("extractor")),
        ["new.dll"]
    );
}

#[test]
fn a_checksum_that_does_not_match_leaves_the_install_alone() {
    let release = FakeRelease::new().unwrap();
    let before = fs::read(release.install_folder().join("digua")).unwrap();

    release
        .write_release_file(
            "SHA256SUMS",
            &format!("{}  {}\n", "0".repeat(64), find_archive_name()),
        )
        .unwrap();

    let output = release.run_update(&[]).unwrap();
    let stderr = String::from_utf8_lossy(&output.stderr);

    assert_eq!(output.status.code(), Some(1));
    assert!(stderr.contains("does not match"), "{stderr}");
    assert_eq!(
        fs::read(release.install_folder().join("digua")).unwrap(),
        before
    );
    assert_eq!(
        list_names(&release.install_folder()),
        ["digua", "extractor"]
    );
}

#[test]
fn check_only_reports_and_the_same_version_is_already_the_latest() {
    let release = FakeRelease::new().unwrap();
    let checked = release.run_update(&["--check"]).unwrap();
    let before = fs::read(release.install_folder().join("digua")).unwrap();

    release.publish(env!("CARGO_PKG_VERSION")).unwrap();

    let current = release.run_update(&[]).unwrap();

    assert!(
        String::from_utf8_lossy(&checked.stdout).contains("→ 99.0.0 is available"),
        "{checked:?}"
    );
    assert_eq!(
        fs::read(release.install_folder().join("digua")).unwrap(),
        before
    );
    assert_eq!(
        String::from_utf8_lossy(&current.stdout).trim(),
        format!("digua {} is the latest release.", env!("CARGO_PKG_VERSION"))
    );
}
