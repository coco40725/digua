//! 不是規則：格式契約

#![allow(clippy::disallowed_methods, clippy::disallowed_types)]
#[allow(dead_code, reason = "這個檔只用到其中幾個 helper")]
#[path = "specs/fixtures/monorepo.rs"]
mod fixtures;

use fixtures::{analyze_changed_repository, read_report_file};

#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn analyze_keeps_both_snapshots_for_later_questions() {
    let workspace = tempfile::tempdir().unwrap();
    let report_directory = analyze_changed_repository(workspace.path()).unwrap();
    let impact = read_report_file(&report_directory, "view-data.json").unwrap();
    let head: digua_core::schema::Snapshot =
        serde_json::from_value(read_report_file(&report_directory, "head-snapshot.json").unwrap())
            .unwrap();
    let base: digua_core::schema::Snapshot =
        serde_json::from_value(read_report_file(&report_directory, "base-snapshot.json").unwrap())
            .unwrap();

    assert_eq!(Some(head.revision.as_str()), impact["head"].as_str());
    assert_eq!(Some(base.revision.as_str()), impact["base"].as_str());
    assert_ne!(head.symbols.len(), 0);
}
