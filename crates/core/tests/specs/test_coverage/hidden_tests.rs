//! 功能：測試覆蓋
//! 規則：測試程式不畫進架構圖，被測的程式照樣留著

use digua_core::view::architecture::strip_tests;

use crate::fixtures::test_split::{DISCOUNT, FORMAT, PAGE, build_shop};

/// 前端測試檔、C# 測試專案和從測試連出去的線都拿掉，頁面、格式化函式和折扣規則還在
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
