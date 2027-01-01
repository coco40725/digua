//! 功能：更新 digua
//! 規則：有新版就下載換上，並說從哪一版換到哪一版；已是最新就說明

#![cfg(unix)]

use std::fs;
use std::process::Command;

use crate::fixtures::fake_release::{FakeRelease, list_names};

/// 有 99.0.0 就換上，並寫出舊版和新版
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

/// 加 `--check` 只說有沒有新版，不安裝；版本相同就說已是最新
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
