//! 功能：測試覆蓋
//! 規則：測試畫了某個元件，那個元件直接畫的子元件也算有測試，再下一層就不算

use std::collections::{BTreeMap, BTreeSet};

use digua_core::view::architecture::{
    ClassKind, SystemClass, SystemMap, SystemModule, SystemProject, SystemRegion, SystemUse,
    SystemUseKind, build_test_coverage,
};

use crate::fixtures::test_coverage::{create_class, create_use};

/// 測試用到路由檔，路由載入的報表頁算有測試，報表頁裡的表格不算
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

/// 報表頁本身沒有測試，它畫的表格也算沒有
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
