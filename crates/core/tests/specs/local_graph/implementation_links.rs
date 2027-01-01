//! 功能：局部圖
//! 規則：介面到實作的線標成實作，不跟一般呼叫混在一起

use digua_core::view::architecture::{SystemUse, SystemUseKind};

use crate::fixtures::extensions::{build_shop_snapshot, compose_system_map};

/// 介面的存檔方法連到實作的存檔方法，標成實作
#[test]
fn system_map_keeps_interface_dispatch_apart_from_calls() {
    let snapshot = build_shop_snapshot();
    let system_map = compose_system_map(&snapshot).unwrap();
    let interface_class = system_map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == "cs:Shop.Api.Orders.IOrderRepository")
        .unwrap();

    assert_eq!(
        interface_class.uses,
        [SystemUse {
            target: "class:cs:Shop.Api.Orders.OrderRepository".to_owned(),
            kind: SystemUseKind::Implements,
            member: Some("SaveAsync".to_owned()),
            target_member: Some("SaveAsync".to_owned()),
            registration: None,
            structural: false,
        }]
    );
}
