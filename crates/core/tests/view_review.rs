#[allow(dead_code, reason = "這個檔只用到其中幾個 helper")]
#[path = "specs/fixtures/view_review.rs"]
mod fixtures;
mod support;

use std::collections::BTreeSet;

use digua_core::view::ViewData;
use digua_core::view::review::CollapseCard;
use fixtures::{PAGE_ROUTE, build_shop_view, find_page_unit};

fn find_collapse_card<'view>(view: &'view ViewData, card: &str) -> Option<&'view CollapseCard> {
    find_page_unit(view)?.paths[0]
        .collapse_cards
        .iter()
        .find(|entry| entry.card == card)
}

/// 不是規則：結構防線
mod structure {
    use super::*;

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
}

/// 不是規則：計算細節
mod calculations {
    use super::*;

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

        let links = collapse_cards
            .iter()
            .flat_map(|entry| entry.children.iter().map(move |child| (entry, child)));

        for (entry, child) in links {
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
