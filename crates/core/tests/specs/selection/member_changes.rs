//! 功能：選取和上下游
//! 規則：類別裡有改動的成員會標出是新增、改內容，還是改簽章

use std::collections::BTreeMap;

use digua_core::view::review::ReviewChangeKind;

use crate::fixtures::architecture_projection::build_shop_view;

/// `LoadAsync` 的參數型別變了標成改簽章，新加的 Validate 標成新增，內容有改的 `OrderForm` 標成改內容
#[test]
fn class_members_carry_the_kind_of_their_change() {
    let view = build_shop_view();
    let architecture = view.architecture.as_ref().unwrap();
    let expected = build_member_changes(&[
        (
            "cs:Shop.Api.Orders.OrderRepository",
            "LoadAsync",
            ReviewChangeKind::Signature,
        ),
        (
            "cs:Shop.Api.Orders.OrderService",
            "Validate",
            ReviewChangeKind::Added,
        ),
        (
            "ts:web/src/orders/OrderForm.tsx",
            "OrderForm",
            ReviewChangeKind::Body,
        ),
    ]);

    assert_eq!(architecture.member_changes, expected);
}

fn build_member_changes(
    changed_members: &[(&str, &str, ReviewChangeKind)],
) -> BTreeMap<String, BTreeMap<String, ReviewChangeKind>> {
    let mut member_changes: BTreeMap<String, BTreeMap<String, ReviewChangeKind>> = BTreeMap::new();

    for (class_key, member, kind) in changed_members {
        member_changes
            .entry((*class_key).to_owned())
            .or_default()
            .insert((*member).to_owned(), *kind);
    }

    member_changes
}
