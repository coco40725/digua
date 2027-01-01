use digua_core::schema::Snapshot;
use digua_core::summary::render_summary;
use digua_core::trace::trace_impact;
use digua_core::ui_language::UiLanguage;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::support::{build_entrypoint, build_snapshot, build_symbol, replace_body_hash};

pub fn render_view_summary((base, head): (&Snapshot, &Snapshot), language: UiLanguage) -> String {
    let report = trace_impact(base, head);
    let view_data = build_view_data(&report, (base, head), ReportExtensions::default());

    render_summary(&view_data, language)
}

pub fn render_changed_method(edges: Vec<digua_core::schema::Edge>) -> String {
    let symbols = vec![
        build_entrypoint(
            "cs:Shop:M:Shop.OrderController.Put(System.Int32)",
            "PUT /orders",
        ),
        build_symbol("cs:Shop:M:Shop.OrderService.Update(System.Int32)", "old"),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[1] = replace_body_hash(&head_symbols[1], "new");

    let head = build_snapshot(head_symbols, edges);

    render_view_summary((&base, &head), UiLanguage::Chinese)
}
