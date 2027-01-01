//! 功能：測試覆蓋
//! 規則：透過測試輔助類別找有沒有測到，最多往下找 3 層輔助類別

use std::collections::BTreeMap;

use digua_core::view::architecture::{ClassKind, SystemMap, SystemUseKind, build_test_coverage};

use crate::fixtures::test_coverage::{build_tested_shop, create_class, create_use};

/// 測試隔 3 層輔助類別用到 `BillingService`：算有測到；隔 4 層：不算
#[test]
fn class_behind_a_fourth_helper_is_not_tested() {
    assert!(is_billing_tested(3));
    assert!(!is_billing_tested(4));
}

fn is_billing_tested(helper_count: usize) -> bool {
    let coverage = build_test_coverage(
        (&build_helper_chain(helper_count), &[], &BTreeMap::new()),
        &BTreeMap::new(),
    );

    coverage
        .tests_by_class
        .get("billing-service")
        .is_some_and(|tests| tests.iter().any(|test| test.name == "BillingTests"))
}

fn build_helper_chain(helper_count: usize) -> SystemMap {
    let mut map = build_tested_shop();
    let helpers = (1..=helper_count).map(|index| {
        let target = if index == helper_count {
            "class:billing-service".to_owned()
        } else {
            format!("class:helper-{}", index + 1)
        };

        (format!("helper-{index}"), format!("Helper{index}"), target)
    });
    let tests = std::iter::once((
        "billing-tests".to_owned(),
        "BillingTests".to_owned(),
        "class:helper-1".to_owned(),
    ));
    let classes = tests.chain(helpers).map(|(key, name, target)| {
        create_class(
            &key,
            &name,
            &format!("Shop.Tests/{name}.cs"),
            Some(ClassKind::Class),
            vec![create_use(&target, SystemUseKind::Calls)],
        )
    });

    map.projects[1].modules[0].classes.extend(classes);

    map
}
