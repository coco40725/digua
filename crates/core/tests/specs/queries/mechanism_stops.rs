//! 功能：用指令查報告
//! 規則：追不下去的地方照實列出原因

use digua_core::query::MechanismBreakReason;
use digua_core::schema::{ChannelKeySource, ChannelKind, ChannelOperation, ChannelTouch};

use crate::fixtures::mechanism::{
    ONLINE_HOOK, READ_ANY, build_answer, build_extended_answer, create_touch,
};

/// useOnline 透過函式庫監聽、readAny 的 key 沒有人填，兩個都列出來並各寫原因
#[test]
fn breaks_name_library_listeners_and_keys_no_caller_fills_in() {
    let mechanism = build_answer("kind:connectivity symbol:storage.ts");
    let breaks: Vec<(&str, MechanismBreakReason)> = mechanism
        .breaks
        .iter()
        .map(|found| (found.touch.symbol.as_str(), found.reason))
        .collect();

    assert_eq!(
        breaks,
        vec![
            (ONLINE_HOOK, MechanismBreakReason::LibraryListener),
            (READ_ANY, MechanismBreakReason::UnresolvedParameter),
        ]
    );
}

/// 寫入儲存的 key 要執行時才決定：列出這個地方，原因寫執行時才知道的 key
#[test]
fn breaks_name_keys_decided_at_run_time() {
    const SAVE_BY_KEY: &str = "ts:src/byKey.ts:saveByKey";

    let touch = ChannelTouch {
        key_source: ChannelKeySource::Dynamic,
        ..create_touch(
            SAVE_BY_KEY,
            (ChannelKind::Storage, ChannelOperation::Write),
            "localStorage:panel.*",
        )
    };
    let mechanism = build_extended_answer("symbol:byKey.ts", &[SAVE_BY_KEY], vec![touch]);
    let breaks: Vec<(&str, MechanismBreakReason)> = mechanism
        .breaks
        .iter()
        .map(|found| (found.touch.symbol.as_str(), found.reason))
        .collect();

    assert_eq!(breaks, [(SAVE_BY_KEY, MechanismBreakReason::DynamicKey)]);
}
