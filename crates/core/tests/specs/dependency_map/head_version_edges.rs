//! 功能：相依地圖
//! 規則：線的兩端照新版的程式算，跟分析出來的關係一條不多、一條不少；只有舊版才有的關係不畫

use std::collections::{BTreeMap, BTreeSet};

use digua_core::link::LinkedRequests;
use digua_core::schema::Symbol;
use digua_core::view::architecture::{
    ArchitectureView, SystemUse, SystemUseKind, build_system_map,
};
use digua_core::view::{ViewData, ViewEdge, ViewEdgeKind, ViewNode};

use crate::fixtures::architecture_projection::build_shop_view;
use crate::fixtures::system_map_edges;
use crate::fixtures::system_map_edges::{KNOWN_DB_SET, SERVICE};
use crate::support::build_symbol;

const CLASS_TARGET_PREFIX: &str = "class:";

const OUTSIDE_TARGET_PREFIXES: [&str; 2] = ["table:", "external:"];

/// 示範商店新版的呼叫、引用、實作、讀寫資料表等關係換算到類別之後，跟系統架構列的完全相同
#[test]
fn map_uses_are_exactly_the_head_edges_projected_onto_class_members() {
    let view = build_shop_view();
    let architecture = view.architecture.as_ref().unwrap();
    let class_keys = list_class_keys(architecture);

    assert_eq!(
        list_map_uses(architecture),
        map_head_edges(&view, &class_keys)
    );
}

/// 新版是 Service 呼叫 Repository，舊版才有的反方向呼叫不會出現
#[test]
fn map_projects_only_head_edges_and_skips_lines_found_in_the_base() {
    const REPOSITORY: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.Save";
    let mut head = system_map_edges::build_shop(KNOWN_DB_SET);

    head.symbols.push(Symbol {
        name: "OrderRepository.Save".to_owned(),
        ..build_symbol(REPOSITORY, "same")
    });

    let head_edge = ViewEdge::new(SERVICE, REPOSITORY, ViewEdgeKind::Calls);
    let base_edge = ViewEdge {
        from_base: true,
        ..ViewEdge::new(REPOSITORY, SERVICE, ViewEdgeKind::Calls)
    };
    let map = build_system_map(
        &head,
        &LinkedRequests::default(),
        &[head_edge, base_edge],
        &BTreeSet::default(),
    );
    let call_targets: Vec<String> = map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .flat_map(|class| {
            class
                .uses
                .iter()
                .map(move |class_use| format!("{}>{}", class.key, class_use.target))
        })
        .filter(|call| !call.contains("table:") && !call.contains("ShopDbContext"))
        .collect();

    assert_eq!(
        call_targets,
        ["cs:Shop.Api.Orders.OrderService>class:cs:Shop.Api.Orders.OrderRepository"]
    );
}

fn list_map_uses(architecture: &ArchitectureView) -> BTreeSet<(String, SystemUse)> {
    architecture
        .map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .flat_map(|class| {
            class
                .uses
                .iter()
                .map(|class_use| (class.key.clone(), class_use.clone()))
        })
        .collect()
}

fn list_class_keys(architecture: &ArchitectureView) -> BTreeSet<String> {
    architecture
        .map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .map(|class| class.key.clone())
        .collect()
}

fn classify_use_kind(kind: ViewEdgeKind) -> SystemUseKind {
    match kind {
        ViewEdgeKind::Calls | ViewEdgeKind::Renders | ViewEdgeKind::External => {
            SystemUseKind::Calls
        }
        ViewEdgeKind::References => SystemUseKind::References,
        ViewEdgeKind::Implements => SystemUseKind::Implements,
        ViewEdgeKind::Overrides => SystemUseKind::Overrides,
        ViewEdgeKind::Requests => SystemUseKind::Requests,
        ViewEdgeKind::Reads => SystemUseKind::Reads,
        ViewEdgeKind::Writes => SystemUseKind::Writes,
        ViewEdgeKind::Maps => SystemUseKind::Maps,
        ViewEdgeKind::Runs => SystemUseKind::Runs,
    }
}

fn map_edge_use(
    edge: &ViewEdge,
    (from, to): (&ViewNode, &ViewNode),
    class_keys: &BTreeSet<String>,
) -> Option<(String, SystemUse)> {
    let kind = classify_use_kind(edge.kind);
    let member = Some(from.member.clone());

    if class_keys.contains(&to.card) {
        let is_same_member = from.card == to.card && from.member == to.member;

        return (!is_same_member).then(|| {
            let target = format!("{CLASS_TARGET_PREFIX}{}", to.card);
            let target_member = Some(to.member.clone());

            (
                from.card.clone(),
                SystemUse {
                    target,
                    kind,
                    member,
                    target_member,
                    registration: None,
                    structural: false,
                },
            )
        });
    }

    let is_outside = OUTSIDE_TARGET_PREFIXES
        .iter()
        .any(|prefix| edge.to.starts_with(prefix));

    is_outside.then(|| {
        let target = edge.to.clone();

        (
            from.card.clone(),
            SystemUse {
                target,
                kind,
                member,
                target_member: None,
                registration: None,
                structural: false,
            },
        )
    })
}

fn map_head_edges(view: &ViewData, class_keys: &BTreeSet<String>) -> BTreeSet<(String, SystemUse)> {
    let nodes_by_id: BTreeMap<&str, &ViewNode> = view
        .nodes
        .iter()
        .map(|node| (node.id.as_str(), node))
        .collect();

    view.edges
        .iter()
        .filter(|edge| !edge.from_base)
        .filter_map(|edge| {
            let from = nodes_by_id.get(edge.from.as_str()).copied()?;
            let to = nodes_by_id.get(edge.to.as_str()).copied()?;

            class_keys.contains(&from.card).then_some(())?;

            map_edge_use(edge, (from, to), class_keys)
        })
        .collect()
}
