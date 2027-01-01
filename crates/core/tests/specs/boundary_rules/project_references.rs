//! 功能：相依規則
//! 規則：C# 專案之間的線，專案檔有寫參考（`ProjectReference`）就算有守住

use digua_core::schema::Snapshot;
use digua_core::view::architecture::{DependencyEdge, DependencyMap};

use crate::fixtures::dependency_map::{build_layered_backend, build_map, find_edge};

/// Api 的專案檔寫了參考 Service，這條線算守住，並寫出是哪個 .csproj
#[test]
fn a_line_between_projects_is_guarded_by_the_project_reference_it_compiles_through() {
    let map = build_map(&build_referencing_backend(&[
        ("Ims.Api", &["Ims.Service"]),
        ("Ims.Service", &["Ims.Core"]),
    ]));
    let root = map.find_level(None).unwrap();
    let api_to_service = find_edge(root, "backend:Ims.Api", "backend:Ims.Service").unwrap();
    let service_to_core = find_edge(root, "backend:Ims.Service", "backend:Ims.Core").unwrap();

    assert_eq!(
        describe_edge_rules(&map, api_to_service),
        ["ProjectReference Ims.Api/Ims.Api.csproj"]
    );
    assert_eq!(
        describe_edge_rules(&map, service_to_core),
        ["ProjectReference Ims.Service/Ims.Service.csproj"]
    );
    assert!(!api_to_service.violation);
}

/// Api 用到 Infrastructure，專案檔卻沒寫參考，這條線不算守住
#[test]
fn a_line_to_a_project_missing_from_the_references_is_not_guarded() {
    let map = build_map(&build_referencing_backend(&[("Ims.Api", &["Ims.Service"])]));
    let root = map.find_level(None).unwrap();
    let api_to_infrastructure =
        find_edge(root, "backend:Ims.Api", "backend:Ims.Infrastructure").unwrap();

    assert!(api_to_infrastructure.rules.is_empty());
}

/// 同一個專案裡，資料夾之間的線不會因為專案參考就算守住
#[test]
fn a_line_between_folders_of_one_project_is_not_guarded_by_its_references() {
    let map = build_map(&build_referencing_backend(&[(
        "Ims.Service",
        &["Ims.Core", "Ims.Service"],
    )]));
    let service = map.find_level(Some("backend:Ims.Service")).unwrap();
    let orders_to_pricing = find_edge(
        service,
        "backend:Ims.Service/Orders",
        "backend:Ims.Service/Pricing",
    )
    .unwrap();

    assert!(orders_to_pricing.rules.is_empty());
}

fn build_referencing_backend(references: &[(&str, &[&str])]) -> Snapshot {
    let mut snapshot = build_layered_backend();

    for project in &mut snapshot.projects {
        let listed = references
            .iter()
            .find(|(assembly, _)| project.assembly.as_deref() == Some(*assembly));

        project.references = listed.map_or_else(Vec::new, |(_, targets)| {
            targets.iter().map(|target| (*target).to_owned()).collect()
        });
    }

    snapshot
}

fn describe_edge_rules(map: &DependencyMap, edge: &DependencyEdge) -> Vec<String> {
    edge.rules
        .iter()
        .map(|index| &map.boundary_rules[*index])
        .map(|rule| format!("{} {}", rule.tool, rule.config))
        .collect()
}
