//! 功能：測試覆蓋
//! 規則：沒人用、沒測試、也不是入口的類別會列出來；它實作的介面有人用，就不算沒人用

use std::collections::BTreeMap;

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::{
    ClassKind, ClassLineage, SystemEntrypoint, SystemMap, SystemModule, SystemProject,
    SystemRegion, SystemUseKind, build_test_coverage,
};

use crate::fixtures::test_coverage::{build_tested_shop, create_class, create_use};

/// `TaipeiClock` 沒被直接用到，但它實作的 `IClock` 有人用，所以不列
#[test]
fn class_implementing_referenced_interface_is_not_flagged_as_orphan() {
    let map = SystemMap {
        projects: vec![SystemProject {
            name: "Shop.Api".to_owned(),
            path: "Shop.Api/Shop.Api.csproj".to_owned(),
            region: SystemRegion::Backend,
            modules: vec![SystemModule {
                name: "Shop.Api".to_owned(),
                classes: vec![
                    create_class(
                        "controller",
                        "OrderController",
                        "Shop.Api/OrderController.cs",
                        Some(ClassKind::Class),
                        vec![create_use("class:clock-interface", SystemUseKind::Calls)],
                    ),
                    create_class(
                        "clock-interface",
                        "IClock",
                        "Shop.Api/IClock.cs",
                        Some(ClassKind::Interface),
                        Vec::new(),
                    ),
                    create_class(
                        "taipei-clock",
                        "TaipeiClock",
                        "Shop.Api/TaipeiClock.cs",
                        Some(ClassKind::Class),
                        Vec::new(),
                    ),
                ],
            }],
        }],
        entrypoints: vec![SystemEntrypoint {
            id: "ep:orders".to_owned(),
            kind: EntrypointKind::Http,
            label: "GET /orders".to_owned(),
            class: "controller".to_owned(),
            member: "List".to_owned(),
            renders: Vec::new(),
            registration: None,
        }],
    };
    let lineage = BTreeMap::from([(
        "taipei-clock".to_owned(),
        ClassLineage {
            extends: Vec::new(),
            implements: vec!["clock-interface".to_owned()],
        },
    )]);

    let coverage = build_test_coverage((&map, &[], &BTreeMap::new()), &lineage);

    assert_eq!(coverage.orphan_classes, Vec::<String>::new());
}

/// `OrphanHelper` 沒人用、沒測試、也不是入口：列出來
#[test]
fn class_nobody_uses_is_listed() {
    let coverage = build_test_coverage(
        (&build_tested_shop(), &[], &BTreeMap::new()),
        &BTreeMap::new(),
    );

    assert_eq!(coverage.orphan_classes, vec!["orphan-helper"]);
}
