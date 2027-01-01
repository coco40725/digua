//! 功能：用指令查報告
//! 規則：追不下去的地方照實列出原因

use digua_core::query::MechanismBreakReason;

use crate::fixtures::mechanism::{ONLINE_HOOK, READ_ANY, build_answer};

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
