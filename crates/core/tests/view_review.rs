mod support;

use std::collections::BTreeSet;

use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot, Symbol};
use digua_core::trace::{TouchedPathKind, trace_impact};
use digua_core::view::review::{CollapseCard, ReviewChangeKind, ReviewUnit, ReviewUnitKind};
use digua_core::view::{ReportExtensions, ViewData, build_view_data};
use support::{build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const PAGE_ROUTE: &str = "ts:web/src/App.tsx:route:/orders";
const ORDERS_PAGE: &str = "ts:web/src/OrdersPage.tsx:OrdersPage";
const ORDER_TABLE: &str = "ts:web/src/OrderTable.tsx:OrderTable";
const ORDERS_QUERY: &str = "ts:web/src/api.ts:ORDERS_QUERY";
const RESOLVER: &str = "cs:Api:M:Shop.OrderResolver.Orders";
const SERVICE: &str = "cs:Api:M:Shop.OrderService.Load(System.Int32)";
const REPOSITORY: &str = "cs:Api:M:Shop.OrderRepository.Load";

fn build_shop(service_hash: &str) -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint(PAGE_ROUTE, "/orders", EntrypointKind::Page),
        build_symbol(ORDERS_PAGE, "page"),
        build_symbol(ORDER_TABLE, "table"),
        build_symbol(ORDERS_QUERY, "query"),
        build_typed_entrypoint(RESOLVER, "Query.orders", EntrypointKind::Graphql),
        build_symbol(SERVICE, service_hash),
        build_symbol(REPOSITORY, "repository"),
    ];
    let edges = vec![
        build_edge(PAGE_ROUTE, ORDERS_PAGE, EdgeKind::Renders),
        build_edge(ORDERS_PAGE, ORDER_TABLE, EdgeKind::Renders),
        build_edge(ORDER_TABLE, ORDERS_QUERY, EdgeKind::Calls),
        build_edge(ORDERS_QUERY, RESOLVER, EdgeKind::Requests),
        build_edge(RESOLVER, SERVICE, EdgeKind::Calls),
        build_edge(SERVICE, REPOSITORY, EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.db_access = vec![build_db_access(REPOSITORY, "SELECT id FROM orders")];

    snapshot
}

fn build_shop_view() -> ViewData {
    let base = build_shop("before");
    let head = build_shop("after");
    let report = trace_impact(&base, &head);

    build_view_data(&report, (&base, &head), ReportExtensions::default())
}

fn find_page_unit(view: &ViewData) -> Option<&ReviewUnit> {
    view.review
        .units
        .iter()
        .find(|unit| unit.kind == ReviewUnitKind::Page)
}

#[test]
fn page_unit_lists_the_api_path_that_reaches_the_change() {
    let view = build_shop_view();
    let unit = find_page_unit(&view).unwrap();
    let path = &unit.paths[0];

    assert_eq!(unit.title, "/orders");
    assert_eq!(path.kind, TouchedPathKind::Api);
    assert_eq!(path.change_keys, [SERVICE]);
    assert_eq!(unit.tables[0].table, "orders");
}

#[test]
fn every_id_a_review_path_draws_exists_in_the_view_data() {
    let view = build_shop_view();
    let node_ids: BTreeSet<&str> = view.nodes.iter().map(|node| node.id.as_str()).collect();
    let edge_ids: BTreeSet<&str> = view.edges.iter().map(|edge| edge.id.as_str()).collect();
    let card_keys: BTreeSet<&str> = view.cards.iter().map(|card| card.key.as_str()).collect();
    let paths: Vec<_> = view
        .review
        .units
        .iter()
        .flat_map(|unit| &unit.paths)
        .collect();

    for path in paths {
        assert!(
            path.symbol_ids
                .iter()
                .all(|id| node_ids.contains(id.as_str()))
        );
        assert!(path.edges.iter().all(|id| edge_ids.contains(id.as_str())));
        assert!(
            path.card_depths
                .keys()
                .all(|key| card_keys.contains(key.as_str()))
        );
        assert!(
            path.anchor_cards
                .iter()
                .all(|key| card_keys.contains(key.as_str()))
        );
    }

    assert!(
        view.nodes
            .iter()
            .all(|node| card_keys.contains(node.card.as_str()))
    );
}

#[test]
fn depth_counts_from_the_first_card_of_each_region() {
    let view = build_shop_view();
    let depths = &find_page_unit(&view).unwrap().paths[0].card_depths;

    assert_eq!(depths.get("ts:web/src/OrdersPage.tsx"), Some(&0));
    assert_eq!(depths.get("ts:web/src/OrderTable.tsx"), Some(&1));
    assert_eq!(depths.get("cs:Shop.OrderResolver"), Some(&0));
    assert_eq!(depths.get("cs:Shop.OrderRepository"), Some(&2));
    assert_eq!(depths.get(PAGE_ROUTE), None);
}

#[test]
fn changes_only_anchors_are_the_entries_and_ends_the_change_reaches() {
    let view = build_shop_view();
    let anchors = &find_page_unit(&view).unwrap().paths[0].anchor_cards;

    assert!(anchors.contains(&PAGE_ROUTE.to_owned()));
    assert!(anchors.contains(&"cs:Shop.OrderResolver".to_owned()));
    assert!(anchors.contains(&"table:orders".to_owned()));
    assert!(!anchors.contains(&"ts:web/src/OrderTable.tsx".to_owned()));
}

fn find_collapse_card<'view>(view: &'view ViewData, card: &str) -> Option<&'view CollapseCard> {
    find_page_unit(view)?.paths[0]
        .collapse_cards
        .iter()
        .find(|entry| entry.card == card)
}

#[test]
fn collapse_cards_link_counted_cards_of_the_same_region_only() {
    let view = build_shop_view();
    let route = find_collapse_card(&view, PAGE_ROUTE).unwrap();
    let query_file = find_collapse_card(&view, "ts:web/src/api.ts").unwrap();
    let resolver = find_collapse_card(&view, "cs:Shop.OrderResolver").unwrap();
    let repository = find_collapse_card(&view, "cs:Shop.OrderRepository").unwrap();

    assert_eq!(route.children, ["ts:web/src/OrdersPage.tsx"]);
    assert_eq!(query_file.parents, ["ts:web/src/OrderTable.tsx"]);
    assert_eq!(query_file.children, Vec::<String>::new());
    assert_eq!(resolver.parents, Vec::<String>::new());
    assert_eq!(resolver.children, ["cs:Shop.OrderService"]);
    assert_eq!(repository.children, Vec::<String>::new());
    assert_eq!(find_collapse_card(&view, "table:orders"), None);
}

#[test]
fn collapse_cards_list_each_parent_before_its_children_and_link_both_ways() {
    let view = build_shop_view();
    let collapse_cards = &find_page_unit(&view).unwrap().paths[0].collapse_cards;
    let position = |card: &str| collapse_cards.iter().position(|entry| entry.card == card);

    assert_eq!(collapse_cards.len(), 7);

    for entry in collapse_cards {
        for child in &entry.children {
            assert!(position(&entry.card) < position(child));
            assert!(
                find_collapse_card(&view, child)
                    .unwrap()
                    .parents
                    .contains(&entry.card)
            );
        }
    }
}

#[test]
fn removed_and_added_overload_in_one_file_merge_into_a_signature_change() {
    let base = build_shop("same");
    let mut head = build_shop("same");

    head.symbols[5] = Symbol {
        id: "cs:Api:M:Shop.OrderService.Load(System.Int64)".to_owned(),
        ..head.symbols[5].clone()
    };

    let report = trace_impact(&base, &head);
    let view = build_view_data(&report, (&base, &head), ReportExtensions::default());

    assert_eq!(view.review.changes.len(), 1);
    assert_eq!(view.review.changes[0].kind, ReviewChangeKind::Signature);
    assert_eq!(
        view.review.changes[0].symbol_ids,
        ["cs:Api:M:Shop.OrderService.Load(System.Int64)", SERVICE]
    );
}
