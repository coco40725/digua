//! 功能：更新 digua
//! 規則：digua 不是用安裝檔裝的就不更新，並說明要怎麼裝

#![cfg(unix)]

use std::fs;

use crate::fixtures::fake_release::FakeRelease;

/// digua 旁邊沒有 `extractor` 資料夾，更新失敗，請人改用 `install.sh` 裝，原本的 digua 不變
#[test]
fn a_digua_without_its_extractors_is_left_alone() {
    let release = FakeRelease::new().unwrap();
    let digua = release.install_folder().join("digua");
    let before = fs::read(&digua).unwrap();

    fs::remove_dir_all(release.install_folder().join("extractor")).unwrap();

    let output = release.run_update(&[]).unwrap();
    let stderr = String::from_utf8_lossy(&output.stderr);

    assert_eq!(output.status.code(), Some(1));
    assert!(
        stderr.contains("does not look like an installed release"),
        "{stderr}"
    );
    assert!(stderr.contains("install.sh"), "{stderr}");
    assert_eq!(fs::read(&digua).unwrap(), before);
}
