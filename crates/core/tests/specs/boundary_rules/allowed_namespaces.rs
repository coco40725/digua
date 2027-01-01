//! 功能：相依規則
//! 規則：C# 測試裡寫的「只能用某些 namespace」，用到清單以外的就標成違規

use digua_core::schema::NamespaceRuleMode;

use crate::fixtures::dependency_map::{
    build_map, build_namespace_ruled_backend, find_service_edge,
};

/// 規則說 Orders 只能用 Pricing，連到 Pricing 的線正常，連到 Core 的線標成違規
#[test]
fn an_only_rule_checks_every_line_from_its_namespace_and_flags_targets_outside_the_list() {
    let map = build_map(&build_namespace_ruled_backend(
        NamespaceRuleMode::Only,
        &["Ims.Service.Orders"],
        &["Ims.Service.Pricing"],
    ));
    let orders_to_pricing = find_service_edge(&map, "backend:Ims.Service/Pricing").unwrap();
    let orders_to_core = find_service_edge(&map, "backend:Ims.Core").unwrap();

    assert_eq!(orders_to_pricing.rules, [0].into_iter().collect());
    assert!(!orders_to_pricing.violation);
    assert_eq!(orders_to_core.rules, [0].into_iter().collect());
    assert!(orders_to_core.violation);
}
