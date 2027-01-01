//! 功能：用指令查報告
//! 規則：兩個地方的儲存 key 有可能是同一個，就當成同一份儲存；固定的字太少、或不同儲存區的不算

use crate::fixtures::mechanism::{DRAFTS, build_answer};

/// 查 `app.orders`，會一起找出 `app.*.draft` 和 `app.orders.draft`
#[test]
fn a_storage_seed_takes_in_keys_that_can_be_the_same_key() {
    let mechanism = build_answer("channel:app.orders");
    let channels: Vec<&str> = mechanism
        .channels
        .iter()
        .map(|channel| channel.channel.as_str())
        .collect();

    assert_eq!(channels, vec![DRAFTS, "localStorage:app.orders.draft"]);
}
