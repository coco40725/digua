//! 不是規則：計算細節

mod support;

use std::collections::{BTreeMap, BTreeSet};

use digua_core::schema::{EdgeKind, ProjectEntry, ProjectStatus, Snapshot, Symbol, SymbolKind};
use digua_core::view::architecture::collect_rendered_classes;
use support::{build_edge, build_snapshot, build_symbol};

const ROUTES_LOADER: &str = "ts:web/src/routes.tsx:loadReportPage";

const REPORT_PAGE: &str = "ts:web/src/ReportPage.tsx:ReportPage";

const REPORT_TABLE: &str = "ts:web/src/ReportTable.tsx:ReportTable";

const FORMAT: &str = "ts:web/src/format.ts:formatReport";

const REPORT_PAGE_TITLE: &str = "ts:web/src/ReportPage.tsx:ReportTitle";

fn build_located(id: &str, path: &str, kind: SymbolKind) -> Symbol {
    let mut symbol = build_symbol(id, "same");

    path.clone_into(&mut symbol.location.path);
    symbol.kind = kind;

    symbol
}

fn build_web() -> Snapshot {
    let symbols = vec![
        build_located(ROUTES_LOADER, "web/src/routes.tsx", SymbolKind::Function),
        build_located(REPORT_PAGE, "web/src/ReportPage.tsx", SymbolKind::Component),
        build_located(
            REPORT_PAGE_TITLE,
            "web/src/ReportPage.tsx",
            SymbolKind::Component,
        ),
        build_located(
            REPORT_TABLE,
            "web/src/ReportTable.tsx",
            SymbolKind::Component,
        ),
        build_located(FORMAT, "web/src/format.ts", SymbolKind::Function),
    ];
    let edges = vec![
        build_edge(ROUTES_LOADER, REPORT_PAGE, EdgeKind::Renders),
        build_edge(REPORT_PAGE, REPORT_TABLE, EdgeKind::Renders),
        build_edge(REPORT_PAGE, REPORT_PAGE_TITLE, EdgeKind::Renders),
        build_edge(REPORT_TABLE, FORMAT, EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = vec![ProjectEntry {
        path: "web/tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    snapshot
}

#[test]
fn only_render_edges_between_different_classes_are_kept_by_class_key() {
    let rendered_classes = collect_rendered_classes(&build_web());

    assert_eq!(
        rendered_classes,
        BTreeMap::from([
            (
                "ts:web/src/ReportPage.tsx".to_owned(),
                BTreeSet::from(["ts:web/src/ReportTable.tsx".to_owned()])
            ),
            (
                "ts:web/src/routes.tsx".to_owned(),
                BTreeSet::from(["ts:web/src/ReportPage.tsx".to_owned()])
            ),
        ])
    );
}
