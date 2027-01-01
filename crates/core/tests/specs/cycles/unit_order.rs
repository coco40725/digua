//! 功能：循環相依
//! 規則：用別人的排前面，被用的排後面；只有循環裡要拿掉的那幾條線會往回指

use digua_core::view::architecture::DependencyLevel;

use crate::fixtures::dependency_order::{HOME, HOME_TITLE, build_map, list_in_order};

const FORM: &str = "ts:web/src/forms/Form.tsx:Form";

const FORM_FIELD: &str = "ts:web/src/forms/Form.tsx:Field";

const USE_FORM: &str = "ts:web/src/hooks/useForm.ts:useForm";

const SEND: &str = "ts:web/src/lib/http.ts:send";

/// 沒有循環時，順序是 pages、forms、hooks、lib，沒有往回指的線
#[test]
fn matrix_order_puts_the_using_unit_above_the_used_one_and_no_plain_edge_points_up() {
    let map = build_map(&[
        (SEND, "ts:web/src/lib/url.ts:join"),
        (USE_FORM, SEND),
        (FORM, USE_FORM),
        (HOME, FORM),
        (HOME, SEND),
    ]);
    let root = map.find_level(None).unwrap();

    assert_eq!(
        list_in_order(root),
        [
            "frontend:pages",
            "frontend:forms",
            "frontend:hooks",
            "frontend:lib"
        ]
    );
    assert_eq!(list_upward(root), Vec::<String>::new());
}

/// pages 用 forms 兩次、forms 用 pages 一次，pages 排前面，往回指的是 forms 到 pages
#[test]
fn inside_a_cycle_the_edge_that_breaks_it_is_the_one_pointing_up() {
    let map = build_map(&[(HOME, FORM), (HOME_TITLE, FORM_FIELD), (FORM, HOME)]);
    let root = map.find_level(None).unwrap();

    assert_eq!(list_in_order(root), ["frontend:pages", "frontend:forms"]);
    assert_eq!(list_upward(root), ["frontend:forms > frontend:pages"]);
}

/// 次數對調，換成 forms 排前面，往回指的是 pages 到 forms
#[test]
fn reversing_the_weights_inside_a_cycle_reverses_the_order() {
    let map = build_map(&[(FORM, HOME), (FORM_FIELD, HOME_TITLE), (HOME, FORM)]);
    let root = map.find_level(None).unwrap();

    assert_eq!(list_in_order(root), ["frontend:forms", "frontend:pages"]);
    assert_eq!(list_upward(root), ["frontend:pages > frontend:forms"]);
}

/// pages、forms、hooks 繞成一圈，往回指的線跟「要拿掉的線」是同一條：hooks 到 pages
#[test]
fn upward_edges_are_exactly_the_edges_that_break_each_cycle() {
    let map = build_map(&[
        (HOME, FORM),
        (HOME_TITLE, FORM_FIELD),
        (FORM, USE_FORM),
        (FORM_FIELD, "ts:web/src/hooks/useForm.ts:useField"),
        (USE_FORM, HOME),
        (USE_FORM, SEND),
    ]);
    let root = map.find_level(None).unwrap();
    let break_edges: Vec<String> = root
        .cycle_breaks
        .iter()
        .flat_map(|cycle_break| &cycle_break.edges)
        .map(|edge| format!("{} > {}", edge.from, edge.to))
        .collect();

    assert_eq!(break_edges, ["frontend:hooks > frontend:pages"]);
    assert_eq!(list_upward(root), break_edges);
    assert_eq!(
        list_in_order(root),
        [
            "frontend:pages",
            "frontend:forms",
            "frontend:hooks",
            "frontend:lib"
        ]
    );
}

/// 打開 pages 這一層，跟外面 lib 之間來回的線都不算往回指
#[test]
fn edges_to_units_outside_the_level_are_never_upward() {
    let map = build_map(&[
        ("ts:web/src/pages/orders/List.tsx:List", SEND),
        (SEND, "ts:web/src/pages/orders/List.tsx:List"),
        (
            "ts:web/src/pages/orders/List.tsx:List",
            "ts:web/src/pages/shared/Grid.tsx:Grid",
        ),
    ]);
    let pages = map.find_level(Some("frontend:pages")).unwrap();

    assert_eq!(
        list_in_order(pages),
        ["frontend:pages/orders", "frontend:pages/shared"]
    );
    assert_eq!(list_upward(pages), Vec::<String>::new());
}

fn list_upward(level: &DependencyLevel) -> Vec<String> {
    level
        .edges
        .iter()
        .filter(|edge| edge.upward)
        .map(|edge| format!("{} > {}", edge.from, edge.to))
        .collect()
}
