//! 功能：更新 digua
//! 規則：下載的檔案校驗不對就不更新

#![cfg(unix)]

use std::fs;

use crate::fixtures::fake_release::{FakeRelease, find_archive_name, list_names};

/// 校驗碼不符，更新失敗並說明，原本的 digua 不變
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
