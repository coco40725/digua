//! 功能：MR 審核的路徑
//! 規則：同一個檔案裡同名方法刪一個、加一個，合成一筆簽章改變

use digua_core::schema::Symbol;
use digua_core::trace::trace_impact;
use digua_core::view::review::ReviewChangeKind;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::view_review::{SERVICE, build_shop};

/// 參數從 `Int32` 改成 `Int64`，改動清單只有一筆，標成簽章改變
#[test]
fn removed_and_added_overload_in_one_file_merge_into_a_signature_change() {
    let base = build_shop("same");
    let mut head = build_shop("same");

    head.symbols[5] = Symbol {
        id: "cs:Api:M:Shop.OrderService.Load(System.Int64)".to_owned(),
        ..head.symbols[5].clone()
    };

    let report = trace_impact(&base, &head);
    let view = build_view_data(&report, (&base, &head), ReportExtensions::default());

    assert_eq!(view.review.changes.len(), 1);
    assert_eq!(view.review.changes[0].kind, ReviewChangeKind::Signature);
    assert_eq!(
        view.review.changes[0].symbol_ids,
        ["cs:Api:M:Shop.OrderService.Load(System.Int64)", SERVICE]
    );
}

/// 同名方法刪一個、加兩個，看不出是哪個改成哪個：三筆各自列出
#[test]
fn one_removed_and_two_added_overloads_stay_separate() {
    let base = build_shop("same");
    let mut head = build_shop("same");

    head.symbols[5] = Symbol {
        id: "cs:Api:M:Shop.OrderService.Load(System.Int64)".to_owned(),
        ..head.symbols[5].clone()
    };
    head.symbols.push(Symbol {
        id: "cs:Api:M:Shop.OrderService.Load(System.String)".to_owned(),
        ..head.symbols[5].clone()
    });

    let report = trace_impact(&base, &head);
    let view = build_view_data(&report, (&base, &head), ReportExtensions::default());
    let mut kinds: Vec<ReviewChangeKind> = view
        .review
        .changes
        .iter()
        .map(|change| change.kind)
        .collect();

    kinds.sort_by_key(|kind| *kind == ReviewChangeKind::Removed);

    assert_eq!(
        kinds,
        [
            ReviewChangeKind::Added,
            ReviewChangeKind::Added,
            ReviewChangeKind::Removed
        ]
    );
}
