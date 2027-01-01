//! 功能：agent 聚焦
//! 規則：目標對不到或對到好幾個時會說清楚，不存新的聚焦，原本的也不會被蓋掉

use serde_json::json;

use crate::fixtures::focus::read_saved_focus;
use crate::fixtures::sample_report::{parse_stdout, run_digua, write_report};

/// 展開的目標寫 Load，對到兩個方法，列出兩個候選，結束碼是 2，什麼都不存
#[test]
fn ambiguous_target_lists_candidates_with_exit_code_two_and_saves_nothing() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &["focus", "--seed", "OrderService.Load", "--expand", "Load"],
    )
    .unwrap();
    let answer = parse_stdout(&output).unwrap();

    assert_eq!(output.status.code(), Some(2));
    assert_eq!(
        (answer["target"].as_str(), answer["role"].as_str()),
        (Some("Load"), Some("expand"))
    );
    assert_eq!(answer["candidates"].as_array().map(Vec::len), Some(2));
    assert!(!report.path().join("focus.json").exists());
}

/// 寫了不存在的卡片，訊息指出是哪一張，上一次的聚焦還在
#[test]
fn unknown_card_fails_with_a_message_and_keeps_the_previous_focus() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let first = run_digua(report.path(), &["focus", "--seed", "OrderService.Load"]).unwrap();
    let unknown = run_digua(report.path(), &["focus", "--show", "card:cs:Shop.Nothing"]).unwrap();
    let message = String::from_utf8_lossy(&unknown.stderr);

    assert_eq!(first.status.code(), Some(0));
    assert_eq!(unknown.status.code(), Some(1));
    assert!(message.contains("card:cs:Shop.Nothing"), "{message}");
    assert_eq!(
        read_saved_focus(report.path())["request"]["seeds"],
        json!(["OrderService.Load"])
    );
}

/// 只給名稱、沒給任何目標，指令失敗，不存檔
#[test]
fn focus_without_any_target_is_refused() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(report.path(), &["focus", "--name", "empty"]).unwrap();

    assert_ne!(output.status.code(), Some(0));
    assert!(!report.path().join("focus.json").exists());
}
