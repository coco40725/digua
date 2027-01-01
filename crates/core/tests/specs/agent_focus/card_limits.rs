//! 功能：agent 聚焦
//! 規則：往上、往下各最多帶出 300 個，超過就停，並說停在哪裡

use crate::fixtures::focus::{SERVICE, build_long_chain, build_seed_focus, build_source_view};

/// 一串 305 個方法，帶到第 300 個就停，標明沒列完，並寫出停在哪個方法
#[test]
fn walk_over_the_node_limit_stops_and_says_where() {
    let view = build_source_view(&build_long_chain(305));
    let focus = build_seed_focus(&view, &[SERVICE]);

    assert_eq!(focus.members.len(), 301);
    assert!(focus.truncated);
    assert_eq!(focus.cut_at, ["cs:Api:M:Shop.Chain.Step299"]);
}

/// 剛好 300 個時全部帶出，不標沒列完
#[test]
fn walk_within_the_node_limit_is_not_truncated() {
    let view = build_source_view(&build_long_chain(300));
    let focus = build_seed_focus(&view, &[SERVICE]);

    assert_eq!(focus.members.len(), 301);
    assert!(!focus.truncated);
}
