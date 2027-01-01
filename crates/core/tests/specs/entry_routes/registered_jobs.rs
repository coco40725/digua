//! 功能：入口清單和路線
//! 規則：背景工作的入口寫出它在哪個檔案、哪一行註冊

use digua_core::schema::{Entrypoint, EntrypointKind, Evidence, Symbol};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::system_map_edges::{KNOWN_DB_SET, build_shop};
use crate::support::build_symbol;

/// `CleanupService` 帶著 `Startup.cs` 第 20 行
#[test]
fn background_job_entry_carries_the_line_that_registers_it_with_the_host() {
    const JOB: &str = "cs:Shop.Api:M:Shop.Api.Orders.CleanupService.ExecuteAsync";
    let registration = Evidence {
        path: "backend/Shop.Api/Startup.cs".to_owned(),
        line: 20,
        touch_lines: Vec::new(),
    };
    let mut snapshot = build_shop(KNOWN_DB_SET);

    snapshot.symbols.push(Symbol {
        name: "CleanupService.ExecuteAsync".to_owned(),
        entrypoint: Some(Entrypoint {
            kind: EntrypointKind::Job,
            route: "CleanupService".to_owned(),
            registration: Some(registration.clone()),
        }),
        ..build_symbol(JOB, "same")
    });

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let entry = view
        .architecture
        .iter()
        .flat_map(|architecture| &architecture.map.entrypoints)
        .find(|entry| entry.label == "CleanupService");

    assert_eq!(
        entry.and_then(|entry| entry.registration.clone()),
        Some(registration)
    );
}
