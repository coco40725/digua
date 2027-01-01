//! 功能：測試覆蓋
//! 規則：沒有測試，又是入口或會寫資料的類別，標成高風險

use std::collections::BTreeMap;

use digua_core::view::architecture::build_test_coverage;

use crate::fixtures::test_coverage::build_tested_shop;

/// `BillingService` 是 API 入口又會寫資料表，沒有測試：標成高風險；`OrderService` 也寫資料表，但有測試：不標
#[test]
fn untested_entrypoint_writing_a_table_is_high_risk() {
    let coverage = build_test_coverage(
        (&build_tested_shop(), &[], &BTreeMap::new()),
        &BTreeMap::new(),
    );

    assert_eq!(coverage.high_risk_uncovered, vec!["billing-service"]);
}
