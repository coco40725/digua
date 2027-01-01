//! 功能：測試覆蓋
//! 規則：放在測試資料夾，或檔名帶 `.test`、`.spec` 的程式檔，才當成測試，不分大小寫

use digua_core::view::architecture::is_test_location;

/// `tests`、`__mocks__`、`e2e`、`Testing` 底下的檔案，以及 `orders.SPEC.mjs`，都算測試
#[test]
fn test_locations_are_test_folders_or_test_file_names_in_any_case() {
    assert!(is_test_location("web/tests/Draft.tsx"));
    assert!(is_test_location("web/__tests__/Draft.tsx"));
    assert!(is_test_location("Spec/Draft.tsx"));
    assert!(is_test_location("web/__mocks__/api.ts"));
    assert!(is_test_location("web/Testing/helpers.ts"));
    assert!(is_test_location("web/e2e/support/drivers.ts"));
    assert!(is_test_location("web/src/Orders.test.tsx"));
    assert!(is_test_location("web/src/orders.SPEC.mjs"));
    assert!(is_test_location("web/src/orders.spec.cts"));
}

/// `latest/Orders.tsx`、`contest.ts`、`orders.test.css` 只是長得像，不算測試
#[test]
fn ordinary_paths_are_not_test_locations() {
    assert!(!is_test_location("web/src/Orders.tsx"));
    assert!(!is_test_location("web/src/tests"));
    assert!(!is_test_location("web/src/latest/Orders.tsx"));
    assert!(!is_test_location("web/src/contest.ts"));
    assert!(!is_test_location("web/src/orders.test.css"));
    assert!(!is_test_location("web/src/orders.test.xts"));
    assert!(!is_test_location("web/src/orders.testing.ts"));
}
