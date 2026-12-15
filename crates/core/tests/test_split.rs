mod support;

use digua_core::schema::{EdgeKind, ProjectEntry, ProjectStatus, Snapshot, Symbol, SymbolKind};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{collect_test_classes, strip_tests};
use digua_core::view::{ReportInputs, build_view_data, compose_report_extensions};
use support::{build_edge, build_snapshot, build_symbol};

const PAGE: &str = "ts:web/src/orders/OrdersPage.tsx:OrdersPage";
const FORMAT: &str = "ts:web/src/orders/format.ts:formatOrder";
const PAGE_TEST: &str = "ts:web/src/orders/OrdersPage.test.tsx:(file)";
const DISCOUNT: &str = "cs:Shop:M:Shop.Pricing.DiscountRule.Compute(System.Decimal)";
const DISCOUNT_TEST: &str = "cs:Shop.Tests:M:Shop.Tests.OrderTests.Discount";
const PAGE_CLASS: &str = "ts:web/src/orders/OrdersPage.tsx";
const CLOCK: &str = "cs:Shop:M:Shop.Time.IClock.get_Now";
const FAKE_CLOCK: &str = "cs:Shop.Tests:M:Shop.Tests.FixedClock.get_Now";

fn build_located(id: &str, path: &str, kind: SymbolKind) -> Symbol {
    let mut symbol = build_symbol(id, "same");

    path.clone_into(&mut symbol.location.path);
    symbol.kind = kind;

    symbol
}

fn build_project(path: &str, assembly: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: assembly.map(str::to_owned),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

fn build_shop() -> Snapshot {
    let symbols = vec![
        build_located(PAGE, "web/src/orders/OrdersPage.tsx", SymbolKind::Component),
        build_located(FORMAT, "web/src/orders/format.ts", SymbolKind::Function),
        build_located(
            PAGE_TEST,
            "web/src/orders/OrdersPage.test.tsx",
            SymbolKind::Function,
        ),
        build_located(DISCOUNT, "Shop/Pricing/DiscountRule.cs", SymbolKind::Method),
        build_located(
            DISCOUNT_TEST,
            "Shop.Tests/OrderTests.cs",
            SymbolKind::Method,
        ),
    ];
    let edges = vec![
        build_edge(PAGE_TEST, PAGE, EdgeKind::Renders),
        build_edge(PAGE, FORMAT, EdgeKind::Calls),
        build_edge(DISCOUNT_TEST, DISCOUNT, EdgeKind::Calls),
        build_edge(CLOCK, FAKE_CLOCK, EdgeKind::Implements),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = vec![
        build_project("web/tsconfig.json", None),
        build_project("Shop/Shop.csproj", Some("Shop")),
        build_project("Shop.Tests/Shop.Tests.csproj", Some("Shop.Tests")),
    ];

    snapshot
}

#[test]
fn stripping_tests_drops_their_symbols_edges_and_projects_but_keeps_the_code_they_test() {
    let stripped = strip_tests(&build_shop());
    let symbol_ids: Vec<&str> = stripped
        .symbols
        .iter()
        .map(|symbol| symbol.id.as_str())
        .collect();
    let edges: Vec<(&str, &str)> = stripped
        .edges
        .iter()
        .map(|edge| (edge.from.as_str(), edge.to.as_str()))
        .collect();
    let project_paths: Vec<&str> = stripped
        .projects
        .iter()
        .map(|project| project.path.as_str())
        .collect();

    assert_eq!(symbol_ids, [PAGE, FORMAT, DISCOUNT]);
    assert_eq!(edges, [(PAGE, FORMAT)]);
    assert_eq!(project_paths, ["web/tsconfig.json", "Shop/Shop.csproj"]);
}

#[test]
fn a_test_file_marks_the_component_it_renders_as_tested_without_entering_the_graph() {
    let full = build_shop();
    let stripped = strip_tests(&full);
    let inputs = ReportInputs {
        test_classes: collect_test_classes(&full),
        ..ReportInputs::default()
    };
    let report = trace_impact(&stripped, &stripped);
    let extensions = compose_report_extensions(&stripped, &stripped, inputs);
    let view = build_view_data(&report, (&stripped, &stripped), extensions);
    let coverage = view.architecture.unwrap().test_coverage;
    let page_tests: Vec<&str> = coverage
        .tests_by_class
        .get(PAGE_CLASS)
        .into_iter()
        .flatten()
        .map(|test| test.path.as_str())
        .collect();

    assert_eq!(page_tests, ["web/src/orders/OrdersPage.test.tsx"]);
    assert!(
        view.nodes.iter().all(|node| !node.id.contains(".test.")),
        "{:?}",
        view.nodes.iter().map(|node| &node.id).collect::<Vec<_>>()
    );
}
