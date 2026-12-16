use std::collections::{BTreeMap, BTreeSet};

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::{
    ClassKind, ClassLineage, SystemClass, SystemEntrypoint, SystemMap, SystemModule, SystemProject,
    SystemRegion, SystemUse, SystemUseKind, build_test_coverage,
};

fn create_class(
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

fn create_use(target: &str, kind: SystemUseKind) -> SystemUse {
    SystemUse {
        target: target.to_owned(),
        kind,
        member: None,
        target_member: None,
        registration: None,
        structural: false,
    }
}

#[test]
fn maps_direct_and_helper_test_coverage_and_flags_high_risk_uncovered() {
    let map = SystemMap {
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
    };

    let coverage = build_test_coverage((&map, &[], &BTreeMap::new()), &BTreeMap::new());

    assert_eq!(coverage.test_class_count, 2);
    assert_eq!(coverage.testable_class_count, 3);
    assert_eq!(coverage.tested_class_count, 1);
    assert_eq!(coverage.tests_by_class["order-service"].len(), 2);
    assert_eq!(coverage.high_risk_uncovered, vec!["billing-service"]);
    assert_eq!(coverage.orphan_classes, vec!["orphan-helper"]);
}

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

fn create_frontend_map(classes: Vec<SystemClass>) -> SystemMap {
    SystemMap {
        projects: vec![SystemProject {
            name: "web".to_owned(),
            path: "web/package.json".to_owned(),
            region: SystemRegion::Frontend,
            modules: vec![SystemModule {
                name: "web".to_owned(),
                classes,
            }],
        }],
        entrypoints: Vec::new(),
    }
}

fn create_key_set(keys: &[&str]) -> BTreeSet<String> {
    keys.iter().map(|key| (*key).to_owned()).collect()
}

fn create_component(key: &str, path: &str, uses: Vec<SystemUse>) -> SystemClass {
    create_class(key, key, path, Some(ClassKind::Component), uses)
}

#[test]
fn a_test_that_renders_the_routes_also_covers_the_pages_they_load_but_not_what_those_pages_render()
{
    let map = create_frontend_map(vec![
        create_component("routes", "web/src/routes.tsx", Vec::new()),
        create_component("report-page", "web/src/ReportPage.tsx", Vec::new()),
        create_component("report-table", "web/src/ReportTable.tsx", Vec::new()),
        create_component("unrouted-page", "web/src/UnroutedPage.tsx", Vec::new()),
        create_component(
            "routes-test",
            "web/src/routes.test.tsx",
            vec![create_use("class:routes", SystemUseKind::Calls)],
        ),
    ]);
    let rendered_classes = BTreeMap::from([
        ("routes".to_owned(), create_key_set(&["report-page"])),
        ("report-page".to_owned(), create_key_set(&["report-table"])),
    ]);

    let coverage = build_test_coverage((&map, &[], &rendered_classes), &BTreeMap::new());
    let tested_keys: BTreeSet<&str> = coverage.tests_by_class.keys().map(String::as_str).collect();

    assert_eq!(tested_keys, BTreeSet::from(["report-page", "routes"]));
}

#[test]
fn a_class_rendered_only_by_an_untested_class_stays_uncovered() {
    let map = create_frontend_map(vec![
        create_component("report-page", "web/src/ReportPage.tsx", Vec::new()),
        create_component("report-table", "web/src/ReportTable.tsx", Vec::new()),
        create_component("helper", "web/src/helper.ts", Vec::new()),
        create_component(
            "helper-test",
            "web/src/helper.test.ts",
            vec![create_use("class:helper", SystemUseKind::Calls)],
        ),
    ]);
    let rendered_classes =
        BTreeMap::from([("report-page".to_owned(), create_key_set(&["report-table"]))]);

    let coverage = build_test_coverage((&map, &[], &rendered_classes), &BTreeMap::new());
    let tested_keys: BTreeSet<&str> = coverage.tests_by_class.keys().map(String::as_str).collect();

    assert_eq!(tested_keys, BTreeSet::from(["helper"]));
}
