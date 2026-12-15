mod support;

use digua_core::schema::{EdgeKind, ProjectEntry, ProjectStatus, Snapshot, Symbol};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{DependencyLevel, DependencyMap};
use digua_core::view::{ReportInputs, build_view_data, compose_report_extensions};
use support::{build_edge, build_snapshot, build_symbol};

fn build_frontend_symbol(id: &str) -> Symbol {
    let mut symbol = build_symbol(id, "same");
    let file_id = id.rsplit_once(':').map_or(id, |(file_id, _)| file_id);

    file_id
        .trim_start_matches("ts:")
        .clone_into(&mut symbol.location.path);

    symbol
}

fn build_frontend(edges: &[(&str, &str)]) -> Snapshot {
    let symbol_ids: std::collections::BTreeSet<&str> =
        edges.iter().flat_map(|(from, to)| [*from, *to]).collect();
    let symbols = symbol_ids.into_iter().map(build_frontend_symbol).collect();
    let code_edges = edges
        .iter()
        .map(|(from, to)| build_edge(from, to, EdgeKind::Calls))
        .collect();
    let mut snapshot = build_snapshot(symbols, code_edges);

    snapshot.projects = vec![ProjectEntry {
        path: "web/tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    snapshot
}

fn build_map(edges: &[(&str, &str)]) -> DependencyMap {
    let snapshot = build_frontend(edges);
    let report = trace_impact(&snapshot, &snapshot);
    let extensions = compose_report_extensions(&snapshot, &snapshot, ReportInputs::default());
    let view = build_view_data(&report, (&snapshot, &snapshot), extensions);

    view.architecture
        .map_or_default(|architecture| architecture.dependencies)
}

fn list_in_order(level: &DependencyLevel) -> Vec<String> {
    let mut ordered: Vec<(usize, String)> = level
        .units
        .iter()
        .map(|ranked| (ranked.order, ranked.id.clone()))
        .collect();

    ordered.sort();

    ordered.into_iter().map(|(_, unit_id)| unit_id).collect()
}

fn list_upward(level: &DependencyLevel) -> Vec<String> {
    level
        .edges
        .iter()
        .filter(|edge| edge.upward)
        .map(|edge| format!("{} > {}", edge.from, edge.to))
        .collect()
}

const HOME: &str = "ts:web/src/pages/Home.tsx:Home";
const HOME_TITLE: &str = "ts:web/src/pages/Home.tsx:Title";
const FORM: &str = "ts:web/src/forms/Form.tsx:Form";
const FORM_FIELD: &str = "ts:web/src/forms/Form.tsx:Field";
const USE_FORM: &str = "ts:web/src/hooks/useForm.ts:useForm";
const SEND: &str = "ts:web/src/lib/http.ts:send";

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

#[test]
fn inside_a_cycle_the_edge_that_breaks_it_is_the_one_pointing_up() {
    let map = build_map(&[(HOME, FORM), (HOME_TITLE, FORM_FIELD), (FORM, HOME)]);
    let root = map.find_level(None).unwrap();

    assert_eq!(list_in_order(root), ["frontend:pages", "frontend:forms"]);
    assert_eq!(list_upward(root), ["frontend:forms > frontend:pages"]);
}

#[test]
fn reversing_the_weights_inside_a_cycle_reverses_the_order() {
    let map = build_map(&[(FORM, HOME), (FORM_FIELD, HOME_TITLE), (HOME, FORM)]);
    let root = map.find_level(None).unwrap();

    assert_eq!(list_in_order(root), ["frontend:forms", "frontend:pages"]);
    assert_eq!(list_upward(root), ["frontend:pages > frontend:forms"]);
}

#[test]
fn members_of_one_cycle_stay_together_between_units_of_the_same_rank() {
    let map = build_map(&[
        ("ts:web/src/app/App.tsx:App", HOME),
        (
            "ts:web/src/app/App.tsx:App",
            "ts:web/src/quick/Quick.tsx:Quick",
        ),
        (
            "ts:web/src/app/App.tsx:App",
            "ts:web/src/zone/Zone.tsx:Zone",
        ),
        (HOME, "ts:web/src/zone/Zone.tsx:Zone"),
        ("ts:web/src/zone/Zone.tsx:Zone", HOME_TITLE),
    ]);
    let root = map.find_level(None).unwrap();

    assert_eq!(
        list_in_order(root),
        [
            "frontend:app",
            "frontend:pages",
            "frontend:zone",
            "frontend:quick"
        ]
    );
    assert_eq!(root.cycles, [["frontend:pages", "frontend:zone"]]);
}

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
