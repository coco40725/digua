//! 功能：用指令查報告
//! 規則：從一個方法出發，同時列出誰呼叫它、它往下動到哪些儲存

use crate::fixtures::mechanism::{PAGE, WRITE, build_answer};

/// 查 `saveLocally`，往上是 `OrderPage`，往下是寫草稿的函式
#[test]
fn a_symbol_seed_draws_who_triggers_it_and_what_it_stores() {
    let mechanism = build_answer("symbol:saveLocally");
    let starts: Vec<(Vec<&str>, Vec<&str>)> = mechanism
        .starts
        .iter()
        .map(|start| {
            let upstream = start.callers.next.iter().map(|step| step.symbol.as_str());
            let downstream = start.callees.next.iter().map(|step| step.symbol.as_str());

            (upstream.collect(), downstream.collect())
        })
        .collect();

    assert_eq!(starts, vec![(vec![PAGE], vec![WRITE])]);
}
