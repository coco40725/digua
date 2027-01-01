//! 功能：用指令查報告
//! 規則：查一張資料表，列出誰讀寫它、怎麼寫、從哪些入口走得到

use crate::fixtures::query::run_query;
use crate::fixtures::sample_report::{ORDER_SAVE, parse_stdout, write_report};

/// 下指令查 orders，回答 `OrderRepository.Save` 會 UPDATE
#[test]
fn table_query_lists_who_writes_the_table() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_query(report.path(), &["table", "orders"]).unwrap();
    let users = parse_stdout(&output).unwrap();

    assert_eq!(users[0]["symbol"]["id"], ORDER_SAVE);
    assert_eq!(users[0]["operations"][0], "UPDATE");
}
