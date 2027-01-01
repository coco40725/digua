//! 功能：用指令查報告
//! 規則：起點的名稱對到超過 5 個方法時，只畫前 5 個的上下游

use digua_core::schema::{ChannelKind, ChannelOperation};

use crate::fixtures::mechanism::{build_extended_answer, create_touch};

/// 六個函式的名稱都含 `openPanel`：只畫 `openPanel1` 到 `openPanel5`
#[test]
fn only_the_first_five_matches_are_drawn() {
    let ids: Vec<String> = (1..=6)
        .map(|index| format!("ts:src/panel.ts:openPanel{index}"))
        .collect();
    let symbols: Vec<&str> = ids.iter().map(String::as_str).collect();
    let touches = ids
        .iter()
        .map(|id| {
            create_touch(
                id,
                (ChannelKind::Storage, ChannelOperation::Read),
                "localStorage:panel",
            )
        })
        .collect();
    let mechanism = build_extended_answer("symbol:openPanel", &symbols, touches);
    let starts: Vec<&str> = mechanism
        .starts
        .iter()
        .map(|start| start.callers.symbol.as_str())
        .collect();

    assert_eq!(starts, symbols[..5]);
}
