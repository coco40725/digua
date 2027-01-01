//! 功能：選取和上下游
//! 規則：透過介面派工時，類別會連到它執行的那個處理類別，並寫出在哪一行註冊

use digua_core::schema::{Dispatch, Evidence, Symbol};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{SystemUse, SystemUseKind};
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::system_map_edges::{KNOWN_DB_SET, SERVICE, build_shop, list_service_uses};
use crate::support::build_symbol;

/// `OrderService` 的 Load 連到 `LoadHandler` 的 Execute，標成「實際執行」，附上 `Startup.cs` 第 12 行
#[test]
fn dispatch_adds_a_runs_use_to_the_running_class_with_its_registration() {
    const HANDLER: &str = "cs:Shop.Api:M:Shop.Api.Orders.LoadHandler.Execute";
    const CONTRACT: &str = "cs:Shop.Api:M:Shop.Api.Orders.IHandler.Execute";
    let registration = Evidence {
        path: "backend/Shop.Api/Startup.cs".to_owned(),
        line: 12,
        touch_lines: Vec::new(),
    };
    let mut snapshot = build_shop(KNOWN_DB_SET);

    snapshot.symbols.push(Symbol {
        name: "LoadHandler.Execute".to_owned(),
        ..build_symbol(HANDLER, "same")
    });
    snapshot.dispatches = vec![Dispatch {
        from: SERVICE.to_owned(),
        via: CONTRACT.to_owned(),
        to: HANDLER.to_owned(),
        evidence: None,
        registration: Some(registration.clone()),
    }];

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let runs_use = SystemUse {
        target: "class:cs:Shop.Api.Orders.LoadHandler".to_owned(),
        kind: SystemUseKind::Runs,
        member: Some("Load".to_owned()),
        target_member: Some("Execute".to_owned()),
        registration: Some(registration),
        structural: false,
    };

    assert!(
        list_service_uses(&view).contains(&runs_use),
        "{:?}",
        list_service_uses(&view)
    );
}
