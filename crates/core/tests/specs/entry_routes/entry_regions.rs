//! 功能：入口清單和路線
//! 規則：入口分成頁面、API、排程三區；GraphQL 只列最上層的查詢和修改，物件底下的欄位不列

use std::collections::BTreeMap;

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::CatalogSection;

use crate::fixtures::architecture_view::{build_backend_map, build_entry, build_view};

/// `Query.orders`、HTTP 和 gRPC 都列在 API，程式進入點 `Main` 列在排程，`Order.items` 不屬於任何一區
#[test]
fn catalog_sections_split_pages_apis_and_jobs_and_leave_nested_graphql_fields_out() {
    let entrypoints = vec![
        build_entry(
            EntrypointKind::Page,
            "/orders",
            "ts:web/Orders.tsx",
            "Orders",
        ),
        build_entry(EntrypointKind::Http, "PUT /orders", "cs:Api", "Put"),
        build_entry(EntrypointKind::Grpc, "Orders.Get", "cs:Api", "Get"),
        build_entry(
            EntrypointKind::Graphql,
            "Query.orders",
            "cs:Query",
            "Orders",
        ),
        build_entry(
            EntrypointKind::Graphql,
            "Mutation.updateOrder",
            "cs:Mutation",
            "Update",
        ),
        build_entry(
            EntrypointKind::Graphql,
            "Order.items",
            "cs:OrderType",
            "Items",
        ),
        build_entry(EntrypointKind::Job, "Reconcile.Run", "cs:Job", "Run"),
        build_entry(EntrypointKind::Main, "Program.Main", "cs:Program", "Main"),
    ];

    let view = build_view(build_backend_map(Vec::new(), entrypoints));

    let sections: BTreeMap<&str, Option<CatalogSection>> = view
        .catalog
        .iter()
        .map(|entry| (entry.label.as_str(), entry.section))
        .collect();

    assert_eq!(sections["/orders"], Some(CatalogSection::Page));
    assert_eq!(sections["PUT /orders"], Some(CatalogSection::Api));
    assert_eq!(sections["Orders.Get"], Some(CatalogSection::Api));
    assert_eq!(sections["Query.orders"], Some(CatalogSection::Api));
    assert_eq!(sections["Mutation.updateOrder"], Some(CatalogSection::Api));
    assert_eq!(sections["Order.items"], None);
    assert_eq!(sections["Reconcile.Run"], Some(CatalogSection::Job));
    assert_eq!(sections["Program.Main"], Some(CatalogSection::Job));
}
