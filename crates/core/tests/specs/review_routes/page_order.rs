//! 功能：MR 審核的路徑
//! 規則：頁面照改動數由多到少排，一樣多時寫入的表多的在前面，再一樣就照名稱

use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::touched_paths::replace_bodies;
use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
};

const PAGES: [(&str, &str); 4] = [
    ("a-reads", "SELECT id FROM shop.a"),
    ("b-reads", "SELECT id FROM shop.b"),
    ("c-writes", "UPDATE shop.c SET total = 1"),
    ("d-busy", "SELECT id FROM shop.d"),
];

/// `/d-busy` 改了兩個方法排第一；其他三頁各改一個，會寫表的 `/c-writes` 在前，剩下照名稱
#[test]
fn pages_are_ordered_by_changes_then_written_tables_then_name() {
    let base = build_pages();
    let changed_ids: Vec<String> = PAGES
        .iter()
        .map(|(page, _)| format!("cs:{page}.Load"))
        .chain(["cs:d-busy.Query".to_owned()])
        .collect();
    let changed: Vec<&str> = changed_ids.iter().map(String::as_str).collect();
    let head = replace_bodies(&base, &changed);
    let report = trace_impact(&base, &head);
    let view = build_view_data(&report, (&base, &head), ReportExtensions::default());
    let titles: Vec<&str> = view
        .review
        .units
        .iter()
        .map(|unit| unit.title.as_str())
        .collect();

    assert_eq!(titles, ["/d-busy", "/c-writes", "/a-reads", "/b-reads"]);
}

fn build_pages() -> Snapshot {
    let symbols = PAGES
        .iter()
        .flat_map(|(page, _)| {
            [
                build_typed_entrypoint(
                    &format!("ts:page:/{page}"),
                    &format!("/{page}"),
                    EntrypointKind::Page,
                ),
                build_symbol(&format!("ts:{page}Request"), "same"),
                build_typed_entrypoint(
                    &format!("cs:{page}.Query"),
                    &format!("Query.{page}"),
                    EntrypointKind::Graphql,
                ),
                build_symbol(&format!("cs:{page}.Load"), "same"),
            ]
        })
        .collect();
    let edges = PAGES
        .iter()
        .flat_map(|(page, _)| {
            let request = format!("ts:{page}Request");
            let query = format!("cs:{page}.Query");

            [
                build_edge(&format!("ts:page:/{page}"), &request, EdgeKind::Calls),
                build_edge(&request, &query, EdgeKind::Requests),
                build_edge(&query, &format!("cs:{page}.Load"), EdgeKind::Calls),
            ]
        })
        .collect();
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.db_access = PAGES
        .iter()
        .map(|(page, sql)| build_db_access(&format!("cs:{page}.Load"), sql))
        .collect();

    snapshot
}
