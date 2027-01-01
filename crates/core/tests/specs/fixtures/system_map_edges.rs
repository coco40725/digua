use digua_core::schema::{DbAccess, ProjectEntry, ProjectStatus, Snapshot, Symbol};
use digua_core::view::ViewData;
use digua_core::view::architecture::SystemUse;

use crate::support::{build_db_access, build_snapshot, build_symbol};

pub const SERVICE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Load";

pub const KNOWN_DB_SET: &str = "cs:Shop.Api:P:Shop.Api.ShopDbContext.Orders";

pub fn build_shop(db_set_id: &str) -> Snapshot {
    let mut snapshot = build_snapshot(
        vec![Symbol {
            name: "OrderService.Load".to_owned(),
            ..build_symbol(SERVICE, "same")
        }],
        Vec::new(),
    );

    snapshot.projects = vec![ProjectEntry {
        path: "backend/Shop.Api/Shop.Api.csproj".to_owned(),
        assembly: Some("Shop.Api".to_owned()),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];
    snapshot.db_access = vec![DbAccess {
        via: Some(db_set_id.to_owned()),
        ..build_db_access(SERVICE, "SELECT id FROM orders")
    }];

    snapshot
}

pub fn list_service_uses(view: &ViewData) -> Vec<SystemUse> {
    view.architecture
        .iter()
        .flat_map(|architecture| &architecture.map.projects)
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .filter(|class| class.key == "cs:Shop.Api.Orders.OrderService")
        .flat_map(|class| class.uses.clone())
        .collect()
}
