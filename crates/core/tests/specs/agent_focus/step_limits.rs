//! 功能：agent 聚焦
//! 規則：可以限制往上往下走幾步

use std::collections::BTreeSet;

use digua_core::query::{FocusRequest, build_focus};

use crate::fixtures::dependency_map::{API_GET, CORE_FIND};
use crate::fixtures::focus::{
    SERVICE, build_long_chain, build_source_view, list_members, to_targets,
};
use crate::fixtures::interface_call::trace_changed_implementation;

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

/// API 呼叫介面算一步，介面到實作再一步：限制 1 步，只到介面
#[test]
fn implementation_behind_an_interface_is_a_second_step() {
    let (_, view) = trace_changed_implementation();
    let request = FocusRequest {
        seeds: to_targets(&[API_GET]),
        depth: Some(1),
        ..FocusRequest::default()
    };
    let focus = build_focus(&view, "interface", request, "2026-12-10T10:00:00Z");

    assert_eq!(list_members(&focus), BTreeSet::from([API_GET, CORE_FIND]));
}
