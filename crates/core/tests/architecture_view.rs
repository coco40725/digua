//! 不是規則：格式契約

#[allow(dead_code, reason = "這個檔只用到其中幾個 helper")]
#[path = "specs/fixtures/architecture_view.rs"]
mod fixtures;

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::SystemRegion;
use fixtures::{
    build_backend_map, build_entry, build_map, build_module, build_page_map, build_project,
    build_type, build_view,
};

#[test]
fn catalog_entry_key_is_kind_and_label() {
    let entry = build_entry(
        EntrypointKind::Graphql,
        "Query.orders",
        "cs:Query",
        "Orders",
    );

    let view = build_view(build_backend_map(Vec::new(), vec![entry]));

    assert_eq!(view.catalog[0].key, "graphql:Query.orders");
}

#[test]
fn map_project_modules_list_class_keys() {
    let project = build_project(
        "Shop.Api",
        SystemRegion::Backend,
        vec![build_module(
            "Shop.Api.Orders",
            vec![build_type("Shop.Api.Orders.OrderService")],
        )],
    );

    let view = build_view(build_map(vec![project], Vec::new()));

    assert_eq!(
        view.groups[0].modules[0].classes,
        vec!["cs:Shop.Api.Orders.OrderService"]
    );
}

#[test]
fn view_carries_the_system_map_unchanged() {
    let map = build_page_map();

    let view = build_view(map.clone());

    assert_eq!(view.map, map);
}
