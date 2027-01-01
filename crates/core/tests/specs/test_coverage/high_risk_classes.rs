//! 功能：測試覆蓋
//! 規則：沒有測試，又是入口、會寫資料表或呼叫外部服務的類別，標成高風險

use std::collections::BTreeMap;

use digua_core::view::architecture::{ClassKind, SystemUseKind, build_test_coverage};

use crate::fixtures::test_coverage::{build_tested_shop, create_class, create_use};

/// `BillingService` 是 API 入口又會寫資料表，沒有測試：標成高風險；`OrderService` 也寫資料表，但有測試：不標
#[test]
fn untested_entrypoint_writing_a_table_is_high_risk() {
    let coverage = build_test_coverage(
        (&build_tested_shop(), &[], &BTreeMap::new()),
        &BTreeMap::new(),
    );

    assert_eq!(coverage.high_risk_uncovered, vec!["billing-service"]);
}

/// 都不是入口、也都沒測：寫資料表的 `StockWriter` 和呼叫外部服務的 `Mailer` 標成高風險，只讀表的 `StockReader` 不標
#[test]
fn untested_class_that_writes_or_calls_out_is_high_risk_without_being_an_entrypoint() {
    let mut map = build_tested_shop();
    let added = [
        ("stock-writer", "table:stock", SystemUseKind::Writes),
        ("mailer", "external:SMTP", SystemUseKind::Calls),
        ("stock-reader", "table:stock", SystemUseKind::Reads),
    ]
    .map(|(key, target, kind)| {
        create_class(
            key,
            key,
            &format!("Shop.Api/{key}.cs"),
            Some(ClassKind::Class),
            vec![create_use(target, kind)],
        )
    });

    map.projects[0].modules[0].classes.extend(added);

    let coverage = build_test_coverage((&map, &[], &BTreeMap::new()), &BTreeMap::new());

    assert_eq!(
        coverage.high_risk_uncovered,
        ["billing-service", "mailer", "stock-writer"]
    );
}
