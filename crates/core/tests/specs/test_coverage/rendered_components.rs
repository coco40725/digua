//! 功能：測試覆蓋
//! 規則：有測試畫出這個元件，就標成有測試，並記下是哪個測試檔

use digua_core::trace::trace_impact;
use digua_core::view::architecture::{collect_test_classes, strip_tests};
use digua_core::view::{ReportInputs, build_view_data, compose_report_extensions};

use crate::fixtures::test_split::build_shop;

const PAGE_CLASS: &str = "ts:web/src/orders/OrdersPage.tsx";

/// `OrdersPage.test.tsx` 畫出訂單頁，訂單頁標成由它測到，測試檔本身不在圖上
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
