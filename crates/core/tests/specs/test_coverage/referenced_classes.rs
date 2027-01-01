//! 功能：測試覆蓋
//! 規則：測試直接用到，或透過測試輔助類別用到的類別，都算有測試

use std::collections::BTreeMap;

use digua_core::view::architecture::build_test_coverage;

use crate::fixtures::test_coverage::build_tested_shop;

/// 測試透過輔助類別用到 `OrderService`：三個該測的類別裡算一個有測試，介面 `IClock` 不計入
#[test]
fn class_reached_through_a_test_helper_counts_as_tested() {
    let coverage = build_test_coverage(
        (&build_tested_shop(), &[], &BTreeMap::new()),
        &BTreeMap::new(),
    );

    assert_eq!(coverage.test_class_count, 2);
    assert_eq!(coverage.testable_class_count, 3);
    assert_eq!(coverage.tested_class_count, 1);
    assert_eq!(coverage.tests_by_class["order-service"].len(), 2);
}
