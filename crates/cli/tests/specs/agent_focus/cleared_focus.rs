//! 功能：agent 聚焦
//! 規則：可以清除聚焦，已經沒有聚焦時再清一次也不會出錯；清除不能跟目標一起給

use crate::fixtures::sample_report::{parse_stdout, run_digua, write_report};

/// 清除和起點一起給會失敗，聚焦還在；單獨清除就拿掉，再清一次也成功
#[test]
fn clear_removes_the_focus_and_cannot_be_mixed_with_targets() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    run_digua(report.path(), &["focus", "--seed", "OrderService.Load"]).unwrap();

    let mixed = run_digua(
        report.path(),
        &["focus", "--clear", "--seed", "OrderService.Load"],
    )
    .unwrap();
    let still_there = report.path().join("focus.json").exists();
    let cleared = run_digua(report.path(), &["focus", "--clear"]).unwrap();
    let cleared_again = run_digua(report.path(), &["focus", "--clear"]).unwrap();

    assert_ne!(mixed.status.code(), Some(0));
    assert!(still_there);
    assert_eq!(cleared.status.code(), Some(0));
    assert_eq!(parse_stdout(&cleared).unwrap()["cleared"], true);
    assert!(!report.path().join("focus.json").exists());
    assert_eq!(cleared_again.status.code(), Some(0));
}
