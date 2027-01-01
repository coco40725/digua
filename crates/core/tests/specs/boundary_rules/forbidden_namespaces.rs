//! 功能：相依規則
//! 規則：C# 測試裡寫的「不能用某個 namespace」，有用到就標成違規；規則沒提到的線不受影響

use digua_core::schema::NamespaceRuleMode;

use crate::fixtures::dependency_map::{
    build_map, build_namespace_ruled_backend, find_service_edge,
};

/// 規則說 Orders 不能用 Pricing，程式用了，這條線標成違規
#[test]
fn a_forbid_rule_checks_the_line_to_its_target_namespace_and_marks_the_use_as_a_violation() {
    let map = build_map(&build_namespace_ruled_backend(
        NamespaceRuleMode::Forbid,
        &["Ims.Service.Orders"],
        &["Ims.Service.Pricing"],
    ));
    let orders_to_pricing = find_service_edge(&map, "backend:Ims.Service/Pricing").unwrap();

    assert_eq!(orders_to_pricing.rules, [0].into_iter().collect());
    assert!(orders_to_pricing.violation);
    assert_eq!(map.boundary_rules[0].tool, "ArchUnitNET");
}

/// 規則只說 Orders 不能用 `Core.Rules`，Orders 到 Pricing 的線不算檢查過，也不算違規
#[test]
fn a_forbid_rule_does_not_check_a_line_to_a_namespace_it_does_not_name() {
    let map = build_map(&build_namespace_ruled_backend(
        NamespaceRuleMode::Forbid,
        &["Ims.Service.Orders"],
        &["Ims.Core.Rules"],
    ));
    let orders_to_pricing = find_service_edge(&map, "backend:Ims.Service/Pricing").unwrap();

    assert!(orders_to_pricing.rules.is_empty());
    assert!(!orders_to_pricing.violation);
}
