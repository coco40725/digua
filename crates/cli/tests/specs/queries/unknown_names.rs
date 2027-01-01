//! 功能：用指令查報告
//! 規則：查不到方法、資料表、網址或資料夾時，說出是哪一個，結束碼是 1

use crate::fixtures::query::run_query;
use crate::fixtures::sample_report::write_report;

/// 查不存在的 `Refund`、`refunds`、`/refunds`，訊息都寫出查的名稱
#[test]
fn a_name_the_report_lacks_is_repeated_in_the_message() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    for (kind, name, message_start) in [
        ("symbol", "Refund", "no symbol matches Refund"),
        ("impact", "Refund", "no symbol matches Refund"),
        (
            "table",
            "refunds",
            "no SQL in the head snapshot touches table refunds",
        ),
        ("route", "/refunds", "no page or API has the route /refunds"),
        (
            "deps",
            "Refund",
            "no project, package, folder or namespace is called Refund",
        ),
    ] {
        let output = run_query(report.path(), &[kind, name]).unwrap();
        let message = String::from_utf8_lossy(&output.stderr);

        assert_eq!(output.status.code(), Some(1), "{kind}");
        assert!(message.contains(message_start), "{kind}: {message}");
    }
}
