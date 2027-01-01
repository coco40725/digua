//! 功能：相依地圖
//! 規則：跳過中間層的引用照樣畫線，不會被當成循環或違規

use digua_core::schema::EdgeKind;

use crate::fixtures::dependency_map::{
    API_GET, CORE_RULE, build_backend, build_layered_edges, build_map, find_edge,
};
use crate::support::build_edge;

/// Api 除了經過 Service，也直接呼叫 Core，Api 到 Core 的線照畫，就是一條普通的線
#[test]
fn edge_that_skips_a_layer_stays_on_the_map_as_a_plain_edge() {
    let mut edges = build_layered_edges();

    edges.push(build_edge(API_GET, CORE_RULE, EdgeKind::Calls));

    let map = build_map(&build_backend(edges));
    let skip = find_edge(
        map.find_level(None).unwrap(),
        "backend:Ims.Api",
        "backend:Ims.Core",
    )
    .unwrap();

    assert!(!skip.in_cycle);
    assert!(!skip.violation);
}
