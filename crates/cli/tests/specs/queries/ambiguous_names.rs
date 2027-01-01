//! 功能：用指令查報告
//! 規則：查影響範圍時名稱對到好幾個方法，就列出候選讓人再挑，不會自己選一個

use crate::fixtures::query::run_query;
use crate::fixtures::sample_report::{INVOICE_LOAD, ORDER_LOAD, parse_stdout, write_report};

/// 查 Load，列出兩個候選，結束碼是 2
#[test]
fn ambiguous_name_exits_with_the_candidates() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_query(report.path(), &["impact", "Load"]).unwrap();
    let candidates = parse_stdout(&output).unwrap();
    let candidate_ids: Vec<&str> = candidates["candidates"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|candidate| candidate["id"].as_str())
        .collect();

    assert_eq!(output.status.code(), Some(2));
    assert_eq!(candidate_ids, [INVOICE_LOAD, ORDER_LOAD]);
}
