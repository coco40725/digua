//! 功能：文字摘要
//! 規則：沒讀到的專案逐一列出，附上原因

use digua_core::schema::{ProjectEntry, ProjectStatus};
use digua_core::ui_language::UiLanguage;

use crate::fixtures::summary::render_view_summary;
use crate::support::build_snapshot;

/// 三個專案裡兩個沒讀到：有原因的寫出第一行，沒原因的寫「沒有原因」，讀到的不列
#[test]
fn every_skipped_project_is_listed_with_its_reason() {
    let mut snapshot = build_snapshot(Vec::new(), Vec::new());

    snapshot.projects = vec![
        build_project("Shop.Api.csproj", ProjectStatus::Analyzed, None),
        build_project(
            "Shop.Jobs.csproj",
            ProjectStatus::Skipped,
            Some("restore failed\nsecond line"),
        ),
        build_project("Shop.Old.csproj", ProjectStatus::Skipped, None),
    ];

    let summary = render_view_summary((&snapshot, &snapshot), UiLanguage::Chinese);

    assert!(
        summary.contains(
            "- 略過 `Shop.Jobs.csproj`：restore failed\n- 略過 `Shop.Old.csproj`：沒有原因\n"
        ),
        "{summary}"
    );
    assert!(!summary.contains("略過 `Shop.Api.csproj`"), "{summary}");
}

fn build_project(path: &str, status: ProjectStatus, reason: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: None,
        status,
        reason: reason.map(str::to_owned),
        references: Vec::new(),
    }
}
