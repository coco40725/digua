//! 功能：局部圖
//! 規則：類別之間的線寫出是哪個方法呼叫哪個方法，同一個檔案裡的呼叫也算

use digua_core::schema::EdgeKind;
use digua_core::view::architecture::{SystemUse, SystemUseKind};

use crate::fixtures::extensions::{
    ORDER_FORM, build_located_symbol, build_shop_snapshot, compose_system_map,
};
use crate::support::build_edge;

const ORDER_FORM_VALIDATE: &str = "ts:web/src/orders/OrderForm.tsx:validateOrder";

/// 訂單服務更新訂單的方法呼叫介面的存檔方法，也連到付款服務
#[test]
fn system_map_uses_name_the_calling_member_and_the_called_member() {
    let snapshot = build_shop_snapshot();
    let system_map = compose_system_map(&snapshot).unwrap();
    let service_class = system_map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == "cs:Shop.Api.Orders.OrderService")
        .unwrap();

    assert_eq!(
        service_class.uses,
        [
            SystemUse {
                target: "class:cs:Shop.Api.Orders.IOrderRepository".to_owned(),
                kind: SystemUseKind::Calls,
                member: Some("UpdateAsync".to_owned()),
                target_member: Some("SaveAsync".to_owned()),
                registration: None,
                structural: false,
            },
            SystemUse {
                target: "external:payments.example.com".to_owned(),
                kind: SystemUseKind::Calls,
                member: Some("UpdateAsync".to_owned()),
                target_member: None,
                registration: None,
                structural: false,
            },
        ]
    );
}

/// 訂單表單呼叫同檔案的驗證函式，這條線留著
#[test]
fn system_map_keeps_calls_between_members_of_the_same_file() {
    let mut snapshot = build_shop_snapshot();

    snapshot.symbols.push(build_located_symbol(
        ORDER_FORM_VALIDATE,
        "validateOrder",
        "web/src/orders/OrderForm.tsx",
        (20, 24),
    ));
    snapshot
        .edges
        .push(build_edge(ORDER_FORM, ORDER_FORM_VALIDATE, EdgeKind::Calls));

    let system_map = compose_system_map(&snapshot).unwrap();
    let form = system_map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == "ts:web/src/orders/OrderForm.tsx")
        .unwrap();

    assert!(form.uses.iter().any(|class_use| {
        class_use.member.as_deref() == Some("OrderForm")
            && class_use.target_member.as_deref() == Some("validateOrder")
    }));
}
