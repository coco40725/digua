use std::collections::BTreeMap;

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::{
    ClassKind, SystemClass, SystemEntrypoint, SystemMap, SystemModule, SystemProject, SystemRegion,
    SystemUse, SystemUseKind,
};

pub fn create_class(
    key: &str,
    name: &str,
    path: &str,
    kind: Option<ClassKind>,
    uses: Vec<SystemUse>,
) -> SystemClass {
    SystemClass {
        key: key.to_owned(),
        name: name.to_owned(),
        path: path.to_owned(),
        kind,
        members: Vec::new(),
        uses,
        member_signatures: BTreeMap::new(),
        member_summaries: BTreeMap::new(),
    }
}

pub fn create_use(target: &str, kind: SystemUseKind) -> SystemUse {
    SystemUse {
        target: target.to_owned(),
        kind,
        member: None,
        target_member: None,
        registration: None,
        structural: false,
    }
}

/// 有測試的 `OrderService`、沒測試的 `BillingService`、介面 `IClock`、沒人用的 `OrphanHelper`。
pub fn build_tested_shop() -> SystemMap {
    SystemMap {
        projects: vec![
            SystemProject {
                name: "Shop.Api".to_owned(),
                path: "Shop.Api/Shop.Api.csproj".to_owned(),
                region: SystemRegion::Backend,
                modules: vec![SystemModule {
                    name: "Shop.Api".to_owned(),
                    classes: vec![
                        create_class(
                            "order-service",
                            "OrderService",
                            "Shop.Api/OrderService.cs",
                            Some(ClassKind::Class),
                            vec![create_use("table:orders", SystemUseKind::Writes)],
                        ),
                        create_class(
                            "billing-service",
                            "BillingService",
                            "Shop.Api/BillingService.cs",
                            Some(ClassKind::Class),
                            vec![create_use("table:invoices", SystemUseKind::Writes)],
                        ),
                        create_class(
                            "clock-interface",
                            "IClock",
                            "Shop.Api/IClock.cs",
                            Some(ClassKind::Interface),
                            Vec::new(),
                        ),
                        create_class(
                            "orphan-helper",
                            "OrphanHelper",
                            "Shop.Api/OrphanHelper.cs",
                            Some(ClassKind::Class),
                            Vec::new(),
                        ),
                    ],
                }],
            },
            SystemProject {
                name: "Shop.Tests".to_owned(),
                path: "Shop.Tests/Shop.Tests.csproj".to_owned(),
                region: SystemRegion::Backend,
                modules: vec![SystemModule {
                    name: "Shop.Tests".to_owned(),
                    classes: vec![
                        create_class(
                            "order-tests",
                            "OrderServiceTests",
                            "Shop.Tests/OrderServiceTests.cs",
                            Some(ClassKind::Class),
                            vec![create_use("class:test-fixture", SystemUseKind::Calls)],
                        ),
                        create_class(
                            "test-fixture",
                            "OrderFixture",
                            "Shop.Tests/OrderFixture.cs",
                            Some(ClassKind::Class),
                            vec![create_use("class:order-service", SystemUseKind::Calls)],
                        ),
                    ],
                }],
            },
        ],
        entrypoints: vec![SystemEntrypoint {
            id: "ep:billing".to_owned(),
            kind: EntrypointKind::Http,
            label: "POST /billing".to_owned(),
            class: "billing-service".to_owned(),
            member: "Charge".to_owned(),
            renders: Vec::new(),
            registration: None,
        }],
    }
}
