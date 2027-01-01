//! 功能：入口清單和路線
//! 規則：改了物件的內容，要路線上有存檔（`SaveChanges`），才算寫入資料表

use digua_core::schema::{EdgeKind, EntityChange, EntrypointKind};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::system_map_edges::{KNOWN_DB_SET, SERVICE, build_shop};
use crate::support::{build_edge, build_symbol, build_typed_entrypoint};

/// 排程改了訂單又有存檔，orders 和 `order_labels` 都標成寫入
#[test]
fn changed_entities_are_written_when_the_route_saves() {
    assert_eq!(
        list_changing_routes(&[SERVICE]),
        [
            ("order_labels".to_owned(), true),
            ("orders".to_owned(), true)
        ]
    );
}

/// 沒有存檔時，只列出有讀到的 `orders`，標成讀取，`order_labels` 不列
#[test]
fn changed_entities_are_not_written_when_nothing_on_the_route_saves() {
    assert_eq!(list_changing_routes(&[]), [("orders".to_owned(), false)]);
}

fn list_changing_routes(entity_saves: &[&str]) -> Vec<(String, bool)> {
    const JOB: &str = "cs:Shop.Api:M:Shop.Api.Orders.RenameJob.Run";
    const RENAME: &str = "cs:Shop.Api:M:Shop.Api.Orders.Order.Rename";
    let mut snapshot = build_shop(KNOWN_DB_SET);

    snapshot.symbols.extend([
        build_typed_entrypoint(JOB, "RenameJob.Run", EntrypointKind::Job),
        build_symbol(RENAME, "same"),
    ]);
    snapshot.edges = vec![
        build_edge(JOB, SERVICE, EdgeKind::Calls),
        build_edge(JOB, RENAME, EdgeKind::Calls),
    ];
    snapshot.entity_changes = ["orders", "order_labels"]
        .map(|table| EntityChange {
            from: RENAME.to_owned(),
            table: table.to_owned(),
            evidence: None,
        })
        .into();
    snapshot.entity_saves = entity_saves.iter().map(|id| (*id).to_owned()).collect();

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());

    view.architecture
        .iter()
        .flat_map(|architecture| &architecture.catalog)
        .flat_map(|entry| &entry.routes)
        .map(|route| (route.label.clone(), route.writes))
        .collect()
}
