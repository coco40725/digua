//! 功能：方法的簽章和說明
//! 規則：系統架構裡，影響路徑經過的類別帶著每個方法的簽章和說明，其他類別只有方法名稱和連線

use digua_core::schema::Snapshot;
use digua_core::trace::trace_impact;
use digua_core::view::architecture::SystemClass;
use digua_core::view::{build_view_data, compose_report_extensions};

use crate::fixtures::trimming::{SERVICE_UPDATE, build_shop_snapshot, build_traced_inputs};

/// 影響路徑只經過訂單服務的一個方法，兩個方法的簽章和說明都留著
#[test]
fn class_with_a_traced_member_keeps_every_member_doc() {
    let head = build_shop_snapshot(Vec::new());
    let classes = list_classes(&head, &head, &[SERVICE_UPDATE]);
    let service = find_class(&classes, "cs:Shop.Api.Orders.OrderService").unwrap();

    assert_eq!(
        service.member_signatures.keys().collect::<Vec<&String>>(),
        ["Other", "UpdateAsync"]
    );
    assert_eq!(service.member_summaries.len(), 2);
}

/// 影響路徑沒經過報表服務，它只留方法名稱和一條連線
#[test]
fn class_without_a_traced_member_keeps_names_and_uses_but_drops_member_docs() {
    let head = build_shop_snapshot(Vec::new());
    let classes = list_classes(&head, &head, &[SERVICE_UPDATE]);
    let report_service = find_class(&classes, "cs:Shop.Api.Reports.ReportService").unwrap();

    assert_eq!(report_service.members, ["Build"]);
    assert_eq!(report_service.uses.len(), 1);
    assert!(report_service.member_signatures.is_empty());
    assert!(report_service.member_summaries.is_empty());
}

fn find_class(classes: &[SystemClass], key: &str) -> Option<SystemClass> {
    classes.iter().find(|class| class.key == key).cloned()
}

fn list_classes(base: &Snapshot, head: &Snapshot, traced_symbols: &[&str]) -> Vec<SystemClass> {
    let report = trace_impact(base, head);
    let extensions = compose_report_extensions(base, head, build_traced_inputs(traced_symbols));
    let view = build_view_data(&report, (base, head), extensions);

    view.architecture
        .into_iter()
        .flat_map(|architecture| architecture.map.projects)
        .flat_map(|project| project.modules)
        .flat_map(|module| module.classes)
        .collect()
}
