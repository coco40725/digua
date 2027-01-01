//! 功能：agent 聚焦
//! 規則：可以限制往上往下走幾步

use std::collections::BTreeSet;

use digua_core::query::{FocusRequest, build_focus};

use crate::fixtures::focus::{
    SERVICE, build_long_chain, build_source_view, list_members, to_targets,
};

/// 限制 2 步，只帶出起點和往下 2 個方法
#[test]
fn depth_limits_how_many_hops_a_seed_walks() {
    let view = build_source_view(&build_long_chain(5));
    let request = FocusRequest {
        seeds: to_targets(&[SERVICE]),
        depth: Some(2),
        ..FocusRequest::default()
    };
    let focus = build_focus(&view, "chain", request, "2026-12-10T10:00:00Z");

    assert_eq!(
        list_members(&focus),
        BTreeSet::from([
            SERVICE,
            "cs:Api:M:Shop.Chain.Step0",
            "cs:Api:M:Shop.Chain.Step1",
        ])
    );
    assert!(!focus.truncated);
}
