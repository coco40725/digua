//! 功能：agent 聚焦
//! 規則：關鍵字搜尋給的候選，都能直接拿來聚焦

use crate::fixtures::sample_report::{parse_stdout, run_digua, write_report};

/// 搜尋 order，把找到的第一個入口和第一張卡交給 `digua focus`，執行成功
#[test]
fn query_search_offers_seeds_that_digua_focus_accepts() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let searched = run_digua(report.path(), &["query", "search", "order"]).unwrap();
    let candidates = parse_stdout(&searched).unwrap();
    let route_seed = candidates["entrypoints"]["candidates"][0]["seed"]
        .as_str()
        .unwrap()
        .to_owned();
    let card_seed = candidates["cards"]["candidates"][0]["seed"]
        .as_str()
        .unwrap()
        .to_owned();
    let output = run_digua(
        report.path(),
        &["focus", "--seed", &route_seed, "--show", &card_seed],
    )
    .unwrap();

    assert_eq!(searched.status.code(), Some(0));
    assert_eq!(route_seed, "PUT /orders/{id}");
    assert!(card_seed.starts_with("card:"), "{card_seed}");
    assert_eq!(output.status.code(), Some(0));
}
