//! 功能：用指令查報告
//! 規則：資料夾裡沒有報告時，說出少了哪個檔案

use crate::fixtures::query::run_query;

/// 在空資料夾查詢，訊息寫出缺 `view-data.json`，結束碼是 1
#[test]
fn missing_report_says_which_file_is_missing() {
    let report = tempfile::tempdir().unwrap();
    let output = run_query(report.path(), &["table", "orders"]).unwrap();
    let message = String::from_utf8_lossy(&output.stderr);

    assert_eq!(output.status.code(), Some(1));
    assert!(message.contains("view-data.json"), "{message}");
}
