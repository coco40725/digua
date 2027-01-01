use digua_core::schema::Snapshot;
use digua_core::trace::trace_impact;
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};

use crate::support::{build_db_access, build_snapshot, build_symbol};

pub const READER: &str = "cs:Ads:M:Ads.CreativeReader.FindAsync";

pub const WRITER: &str = "cs:Ads:M:Ads.CreativeWriter.DeleteAsync";

pub fn build_creative_snapshot(body_hash: &str, statements: [&str; 2]) -> Snapshot {
    let mut snapshot = build_snapshot(
        vec![
            build_symbol(READER, body_hash),
            build_symbol(WRITER, body_hash),
        ],
        Vec::new(),
    );

    snapshot.db_access = vec![
        build_db_access(READER, statements[0]),
        build_db_access(WRITER, statements[1]),
    ];

    snapshot
}

pub fn build_mixed_spelling_view(statements: [&str; 2]) -> ViewData {
    let base = build_creative_snapshot("old", statements);
    let head = build_creative_snapshot("new", statements);
    let report = trace_impact(&base, &head);
    let extensions = compose_report_extensions(&base, &head, ReportInputs::default());

    build_view_data(&report, (&base, &head), extensions)
}

pub fn list_table_node_ids(view: &ViewData) -> Vec<&str> {
    view.nodes
        .iter()
        .map(|node| node.id.as_str())
        .filter(|id| id.starts_with("table:"))
        .collect()
}

pub const MIXED_SPELLINGS: [&str; 2] = [
    "SELECT id, name FROM creative WHERE id = @Id",
    "UPDATE adexchange.creative SET deleted = 1 WHERE id = @Id",
];
