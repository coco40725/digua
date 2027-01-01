//! 功能：用指令查報告
//! 規則：從寫入儲存的地方往上追到頁面，路上不列測試

use crate::fixtures::mechanism::{PAGE, SAVE_LOCALLY, WRITE, build_answer, collect_steps};

/// 寫草稿的函式往上是 `saveLocally`，再往上是 `OrderPage`，呼叫它的測試不列
#[test]
fn a_writer_is_traced_up_to_the_page_without_its_tests() {
    let mechanism = build_answer("channel:app.*.draft");
    let callers: Vec<String> = mechanism
        .writers
        .iter()
        .flat_map(|writer| collect_steps(&writer.callers))
        .map(|step| step.symbol.clone())
        .collect();

    assert_eq!(callers, vec![WRITE, SAVE_LOCALLY, PAGE]);
}
