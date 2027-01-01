//! 功能：循環相依
//! 規則：前端和後端互相用到不算循環，只看同一區裡的線

use digua_core::schema::{EdgeKind, EntrypointKind};

use crate::fixtures::dependency_map::{
    API_GET, build_backend, build_frontend_symbol, build_map, build_project, find_edge,
};
use crate::support::{build_edge, build_typed_entrypoint};

const PAGE: &str = "ts:web/src/pages/Home.tsx:Home";

/// 首頁打後端的 API，後端又用到首頁：兩條線都在，但不標成循環
#[test]
fn frontend_and_backend_using_each_other_are_not_a_cycle() {
    let mut snapshot = build_backend(vec![
        build_edge(PAGE, API_GET, EdgeKind::Requests),
        build_edge(API_GET, PAGE, EdgeKind::References),
    ]);

    snapshot.symbols.retain(|symbol| symbol.id != API_GET);
    snapshot.symbols.extend([
        build_frontend_symbol(PAGE),
        build_typed_entrypoint(API_GET, "GET /orders", EntrypointKind::Http),
    ]);
    snapshot
        .projects
        .push(build_project("web/tsconfig.json", None));

    let map = build_map(&snapshot);
    let root = map.find_level(None).unwrap();

    for (from, to) in [
        ("frontend:pages", "backend:Ims.Api"),
        ("backend:Ims.Api", "frontend:pages"),
    ] {
        assert!(
            !find_edge(root, from, to).unwrap().in_cycle,
            "{from} > {to}"
        );
    }

    assert_eq!(root.cycles, [] as [Vec<String>; 0]);
}
