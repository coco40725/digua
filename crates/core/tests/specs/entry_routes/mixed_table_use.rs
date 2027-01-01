//! 功能：入口清單和路線
//! 規則：同一張表在路線上既被讀也被寫，算寫入

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::{RouteEndKind, SystemUseKind};

use crate::fixtures::architecture_view::{
    build_backend_map, build_class, build_entry, build_use, build_view, describe_route_names,
    find_catalog_routes,
};

/// 入口自己讀 t1、呼叫的方法再寫 t1，只列一筆、標成寫入，路線留最先走到的那條
#[test]
fn end_reached_by_a_read_and_a_later_write_counts_as_written_and_keeps_the_first_trail() {
    let first = build_class(
        "cs:A",
        "A.cs",
        vec![
            build_use("Run", "table:t1", None, SystemUseKind::Reads),
            build_use("Run", "class:cs:B", Some("Go"), SystemUseKind::Calls),
        ],
    );
    let second = build_class(
        "cs:B",
        "B.cs",
        vec![build_use("Go", "table:t1", None, SystemUseKind::Writes)],
    );
    let job = build_entry(EntrypointKind::Job, "A.Run", "cs:A", "Run");

    let view = build_view(build_backend_map(vec![first, second], vec![job]));

    let routes = find_catalog_routes(&view, "A.Run");

    assert_eq!(routes.len(), 1);
    assert!(routes[0].writes);
    assert_eq!(routes[0].end_kind, Some(RouteEndKind::Write));
    assert_eq!(describe_route_names(&routes[0]), vec!["A.Run > t1"]);
}

/// 先透過 `DbSet` 讀 orders、後面又寫，orders 標成寫入；只讀的 labels 標成讀取
#[test]
fn end_mapped_by_a_written_db_set_counts_as_written_even_when_it_was_read_first() {
    let store = build_class(
        "cs:Store",
        "Store.cs",
        vec![
            build_use("Run", "class:cs:Db", Some("Orders"), SystemUseKind::Reads),
            build_use("Run", "class:cs:Db", Some("Labels"), SystemUseKind::Reads),
            build_use("Run", "class:cs:Store", Some("Save"), SystemUseKind::Calls),
            build_use("Save", "class:cs:Db", Some("Orders"), SystemUseKind::Writes),
        ],
    );
    let db = build_class(
        "cs:Db",
        "Db.cs",
        vec![
            build_use("Orders", "table:orders", None, SystemUseKind::Maps),
            build_use("Labels", "table:labels", None, SystemUseKind::Maps),
        ],
    );
    let job = build_entry(EntrypointKind::Job, "Store.Run", "cs:Store", "Run");

    let view = build_view(build_backend_map(vec![store, db], vec![job]));

    let ends: Vec<(String, bool)> = find_catalog_routes(&view, "Store.Run")
        .into_iter()
        .map(|route| (route.label, route.writes))
        .collect();

    assert_eq!(
        ends,
        [("orders".to_owned(), true), ("labels".to_owned(), false)]
    );
}
