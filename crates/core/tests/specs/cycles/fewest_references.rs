//! 功能：循環相依
//! 規則：每個循環都指出拿掉哪些引用就能解開，選引用數最少的一組

use digua_core::schema::EdgeKind;
use digua_core::view::architecture::{
    BreakEdge, CycleBreak, FeedbackArcSet, ReferenceSite, SystemUseKind,
};

use crate::fixtures::cycle_breaks::{
    CORE_FIND, CORE_RULE, RULE_PATH, SERVICE_LOAD, SERVICE_PRICE, build_backend,
    build_lopsided_cycle, build_view, list_root_breaks,
};
use crate::fixtures::feedback_arc_set::create_arc;
use crate::support::build_edge;

/// Service 用到 Core 兩次、Core 用到 Service 一次，指出要拿掉的是 `OrderRule.cs` 第 12 行那一次
#[test]
fn cycle_break_is_the_single_reference_going_against_the_rest_with_its_line() {
    let view = build_view(&build_lopsided_cycle());
    let cycle_breaks = list_root_breaks(&view);

    assert_eq!(
        cycle_breaks,
        [CycleBreak {
            references: 1,
            exact: true,
            edges: vec![BreakEdge {
                from: "backend:Ims.Core".to_owned(),
                to: "backend:Ims.Service".to_owned(),
                count: 1,
                sites: vec![ReferenceSite {
                    path: RULE_PATH.to_owned(),
                    line: 12,
                    kind: SystemUseKind::Calls,
                    from: CORE_RULE.to_owned(),
                    to: SERVICE_PRICE.to_owned(),
                }],
            }],
        }]
    );
}

/// 沒有循環的那一層，不會列出要拿掉的引用
#[test]
fn level_without_cycles_has_no_cycle_breaks() {
    let snapshot = build_backend(
        &[SERVICE_LOAD, CORE_FIND],
        vec![build_edge(SERVICE_LOAD, CORE_FIND, EdgeKind::Calls)],
    );

    let view = build_view(&snapshot);

    assert_eq!(list_root_breaks(&view), []);
}

/// 拿掉一條 3 筆引用的線就能解開，不會選兩條合計 4 筆的
#[test]
fn one_heavier_shared_edge_beats_two_light_edges() {
    let arcs = [
        create_arc(0, 1, 3),
        create_arc(1, 0, 2),
        create_arc(1, 2, 5),
        create_arc(2, 0, 2),
    ];
    let arc_set = FeedbackArcSet::new(3, &arcs);

    assert_eq!(arc_set.arcs, [0]);
}
