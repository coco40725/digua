#![cfg(unix)]

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

pub const NEW_DIGUA: &str = "#!/bin/sh\necho new digua\n";

pub struct FakeRelease {
    pub root: tempfile::TempDir,
}

impl FakeRelease {
    pub fn new() -> Result<Self, String> {
        let root = tempfile::tempdir().map_err(|error| error.to_string())?;
        let release = Self { root };

        release.install_current_digua()?;
        release.publish("99.0.0")?;

        Ok(release)
    }

    pub fn install_folder(&self) -> PathBuf {
        self.root.path().join("install")
    }

    pub fn release_folder(&self) -> PathBuf {
        self.root.path().join("release")
    }

    pub fn install_current_digua(&self) -> Result<(), String> {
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

    pub fn publish(&self, version: &str) -> Result<(), String> {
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

    pub fn write_release_file(&self, name: &str, text: &str) -> Result<(), String> {
        fs::write(self.release_folder().join(name), text).map_err(|error| error.to_string())
    }

    pub fn run_update(&self, arguments: &[&str]) -> Result<Output, String> {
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

pub fn find_archive_name() -> &'static str {
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("macos", "aarch64") => "digua-macos-arm64.tar.gz",
        ("macos", _) => "digua-macos-x64.tar.gz",
        (_, "aarch64") => "digua-linux-arm64.tar.gz",
        _ => "digua-linux-x64.tar.gz",
    }
}

pub fn run_tool(command: &mut Command) -> Result<String, String> {
    let output = command.output().map_err(|error| error.to_string())?;

    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).into_owned())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).into_owned())
    }
}

pub fn list_names(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();

    names.sort();

    names
}
