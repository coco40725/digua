//! 功能：入口清單和路線
//! 規則：頁面列出它打的每支 API，以及那支 API 最後碰到的資料表和服務；會寫入的排前面

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::{SystemMemberRef, SystemUseKind};

use crate::fixtures::architecture_view::{
    build_backend_map, build_class, build_entry, build_page_map, build_type, build_use, build_view,
    describe_route_names, find_catalog_routes,
};

/// `/orders` 打 PUT 和 GET 兩支 API，PUT 會寫表所以排前面，並列出 `shop.orders` 和 mailer；對不到 API 入口的請求不列
#[test]
fn page_routes_are_the_declared_apis_it_requests_with_their_ends() {
    let view = build_view(build_page_map());

    let routes = find_catalog_routes(&view, "/orders");

    let labels: Vec<&str> = routes.iter().map(|route| route.label.as_str()).collect();

    assert_eq!(labels, vec!["PUT /orders/{id}", "GET /orders"]);

    let update = &routes[0];

    assert_eq!(update.key, "page:/orders|class:cs:OrderController#Update");
    assert!(update.writes);
    assert_eq!(update.end_kind, None);

    let end_targets: Vec<&str> = update.ends.iter().map(|end| end.target.as_str()).collect();

    assert_eq!(end_targets, vec!["table:shop.orders", "external:mailer"]);
    assert_eq!(
        describe_route_names(update),
        vec![
            "/orders > PUT /orders/{id} > shop.orders",
            "/orders > PUT /orders/{id} > mailer"
        ]
    );
}

/// `GET /orders` 沒碰到任何表或服務，路線就停在這支 API
#[test]
fn page_route_without_ends_keeps_the_request_as_its_path() {
    let view = build_view(build_page_map());

    let routes = find_catalog_routes(&view, "/orders");

    let list = &routes[1];

    assert!(!list.writes);
    assert_eq!(list.ends.len(), 0);
    assert_eq!(list.paths.len(), 1);
    assert_eq!(
        list.paths[0].key,
        "route:page:/orders|class:ts:web/src/OrdersPage.tsx#OrdersPage>class:cs:OrderController#List"
    );
    assert_eq!(describe_route_names(list), vec!["/orders > GET /orders"]);
}

/// API 是由頁面裡的子元件打的，也算這個頁面打的
#[test]
fn page_walk_starts_from_every_rendered_component() {
    let shell = build_class("ts:web/src/Shell.tsx", "web/src/Shell.tsx", Vec::new());
    let panel = build_class(
        "ts:web/src/Panel.tsx",
        "web/src/Panel.tsx",
        vec![build_use(
            "Panel",
            "class:cs:Api",
            Some("Get"),
            SystemUseKind::Requests,
        )],
    );
    let api = build_type("Api");
    let mut page = build_entry(
        EntrypointKind::Page,
        "/panel",
        "ts:web/src/Shell.tsx",
        "Shell",
    );

    page.renders = vec![SystemMemberRef {
        class: "ts:web/src/Panel.tsx".to_owned(),
        member: "Panel".to_owned(),
    }];

    let endpoint = build_entry(EntrypointKind::Http, "GET /api", "cs:Api", "Get");

    let view = build_view(build_backend_map(
        vec![shell, panel, api],
        vec![page, endpoint],
    ));

    let labels: Vec<String> = find_catalog_routes(&view, "/panel")
        .into_iter()
        .map(|route| route.label)
        .collect();

    assert_eq!(labels, vec!["GET /api"]);
}

/// 頁面自己打一次、透過 hook 又打一次同一支 API，只列一筆
#[test]
fn page_requesting_one_api_twice_keeps_one_route_on_the_first_trail() {
    let page_uses = vec![
        build_use("Page", "class:cs:Api", Some("Get"), SystemUseKind::Requests),
        build_use(
            "Page",
            "class:ts:web/src/useApi.ts",
            Some("useApi"),
            SystemUseKind::Calls,
        ),
    ];
    let page = build_class("ts:web/src/Page.tsx", "web/src/Page.tsx", page_uses);
    let hook_use = build_use(
        "useApi",
        "class:cs:Api",
        Some("Get"),
        SystemUseKind::Requests,
    );
    let hook = build_class("ts:web/src/useApi.ts", "web/src/useApi.ts", vec![hook_use]);
    let entrypoints = vec![
        build_entry(EntrypointKind::Page, "/page", "ts:web/src/Page.tsx", "Page"),
        build_entry(EntrypointKind::Http, "GET /api", "cs:Api", "Get"),
    ];

    let view = build_view(build_backend_map(
        vec![page, hook, build_type("Api")],
        entrypoints,
    ));

    let routes = find_catalog_routes(&view, "/page");

    assert_eq!(routes.len(), 1);
    assert_eq!(describe_route_names(&routes[0]), vec!["/page > GET /api"]);
}
