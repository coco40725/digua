//! 功能：方法的簽章和說明
//! 規則：每個有寫說明的方法，報告都帶著它的說明，這次刪掉的也有

use digua_core::view::compose_report_extensions;

use crate::fixtures::extensions::{SAVE_ORDER, build_inputs};
use crate::fixtures::trimming::{
    REPORT_BUILD, SERVICE_OTHER, SERVICE_UPDATE, build_documented, build_traced_inputs,
};
use crate::fixtures::{extensions, trimming};

const REMOVED_HELPER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Validate";

/// 六個方法和元件裡只有兩個寫了說明，就只列這兩個
#[test]
fn docs_are_keyed_by_symbol_id() {
    let snapshot = extensions::build_shop_snapshot();
    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());
    let documented: Vec<&str> = extensions.docs.keys().map(String::as_str).collect();

    assert_eq!(documented, [extensions::CONTROLLER, SAVE_ORDER]);
}

/// 沒受影響的方法，說明也帶著
#[test]
fn docs_cover_every_symbol_not_only_the_traced_paths() {
    let head = trimming::build_shop_snapshot(Vec::new());
    let extensions = compose_report_extensions(
        &head,
        &head,
        build_traced_inputs(&[trimming::CONTROLLER, SERVICE_UPDATE]),
    );
    let documented: Vec<&str> = extensions.docs.keys().map(String::as_str).collect();

    assert!(documented.contains(&trimming::CONTROLLER));
    assert!(documented.contains(&SERVICE_OTHER));
    assert!(documented.contains(&REPORT_BUILD));
}

/// 這次刪掉的方法，還看得到原本的說明
#[test]
fn doc_of_a_removed_symbol_is_kept() {
    let base = trimming::build_shop_snapshot(vec![build_documented(REMOVED_HELPER, "Validate")]);
    let head = trimming::build_shop_snapshot(Vec::new());
    let extensions =
        compose_report_extensions(&base, &head, build_traced_inputs(&[REMOVED_HELPER]));
    let documented: Vec<&str> = extensions.docs.keys().map(String::as_str).collect();

    assert!(documented.contains(&REMOVED_HELPER));
}
