//! 功能：前端請求對到後端 API
//! 規則：前端和後端的分析結果合成一份，兩邊找到的東西都留著

use digua_core::merge::merge_snapshots;

use crate::fixtures::link::{build_backend, build_http_request};
use crate::support::build_snapshot;

/// 後端有七個入口、前端有一個請求，合併後都在，資料庫種類也還在
#[test]
fn merged_snapshot_keeps_both_extractors_content() {
    let mut frontend = build_snapshot(Vec::new(), Vec::new());

    frontend.extractor.id = "typescript-compiler".to_owned();
    frontend.outbound_requests = vec![build_http_request("GET", "/reports")];

    let mut backend = build_backend(Vec::new());

    backend.database_kinds = vec!["mysql".to_owned()];

    let merged = merge_snapshots("abc", vec![backend, frontend]);

    assert_eq!(merged.revision, "abc");
    assert_eq!(merged.database_kinds, ["mysql"]);
    assert_eq!(merged.extractor.id, "test+typescript-compiler");
    assert_eq!(merged.symbols.len(), 7);
    assert_eq!(merged.outbound_requests.len(), 1);
}
