//! 功能：循環相依
//! 規則：互相用到的單元標成一個循環，循環裡的線都標出來，循環外的線不受影響

use digua_core::schema::{Edge, EdgeKind};
use digua_core::view::architecture::{DependencyEdge, DependencyLevel};

use crate::fixtures::dependency_map::{
    API_LIST, API_STARTUP, CORE_RULE, SERVICE_PRICE, build_backend, build_frontend,
    build_layered_edges, build_map, find_edge,
};
use crate::support::build_edge;

/// Core 和 Service 互相用到，標成一個循環，來回兩條線都標記
#[test]
fn two_projects_using_each_other_form_a_cycle() {
    let mut edges = build_layered_edges();

    edges.push(build_edge(CORE_RULE, SERVICE_PRICE, EdgeKind::Calls));

    let map = build_map(&build_backend(edges));
    let root = map.find_level(None).unwrap();
    let in_cycle: Vec<String> = root
        .edges
        .iter()
        .filter(|edge| edge.in_cycle)
        .map(|edge| format!("{} > {}", edge.from, edge.to))
        .collect();

    assert_eq!(root.cycles, [["backend:Ims.Core", "backend:Ims.Service"]]);
    assert_eq!(
        in_cycle,
        [
            "backend:Ims.Core > backend:Ims.Service",
            "backend:Ims.Service > backend:Ims.Core",
        ]
    );
}

/// Api、Service、Core 繞成一圈，算一個循環；Infrastructure 不在裡面，它連到 Core 的線也不標
#[test]
fn three_projects_in_a_ring_form_one_cycle_and_the_rest_stay_outside_it() {
    let mut edges: Vec<Edge> = build_layered_edges()
        .into_iter()
        .filter(|edge| edge.from != API_STARTUP)
        .collect();

    edges.push(build_edge(CORE_RULE, API_LIST, EdgeKind::Calls));

    let map = build_map(&build_backend(edges));
    let root = map.find_level(None).unwrap();
    let infrastructure_to_core =
        find_edge(root, "backend:Ims.Infrastructure", "backend:Ims.Core").unwrap();
    let cycle_numbers: Vec<Option<usize>> = root.units.iter().map(|unit| unit.cycle).collect();

    assert_eq!(
        root.cycles,
        [["backend:Ims.Api", "backend:Ims.Core", "backend:Ims.Service"]]
    );
    assert_eq!(cycle_numbers, [Some(0), Some(0), None, Some(0)]);
    assert!(!infrastructure_to_core.in_cycle);
}

/// pages 和 forms 互相用到，這兩條線標成循環，從它們連到 hooks、lib 的線不標
#[test]
fn edges_inside_a_cycle_are_marked_and_the_edge_leaving_it_stays_plain() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/forms/Form.tsx:Form",
            ),
            (
                "ts:web/src/forms/Form.tsx:Form",
                "ts:web/src/pages/Home.tsx:Home",
            ),
            (
                "ts:web/src/forms/Form.tsx:Form",
                "ts:web/src/hooks/useForm.ts:use",
            ),
            (
                "ts:web/src/hooks/useForm.ts:use",
                "ts:web/src/lib/http.ts:send",
            ),
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/lib/http.ts:send",
            ),
        ],
    );
    let map = build_map(&snapshot);
    let root = map.find_level(None).unwrap();

    assert!(find_edge(root, "frontend:pages", "frontend:lib").is_some());
    assert_eq!(
        describe_marked_edges(root, |edge| edge.in_cycle),
        [
            "frontend:forms > frontend:pages",
            "frontend:pages > frontend:forms"
        ]
    );
}

fn describe_marked_edges(
    level: &DependencyLevel,
    is_marked: fn(&DependencyEdge) -> bool,
) -> Vec<String> {
    level
        .edges
        .iter()
        .filter(|edge| is_marked(edge))
        .map(|edge| format!("{} > {}", edge.from, edge.to))
        .collect()
}
