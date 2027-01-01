//! 功能：局部圖
//! 規則：只有 class 宣告的才叫「實作」；把物件直接填進介面的不算

use digua_core::schema::{Edge, EdgeKind, EdgeResolution, ProjectEntry, ProjectStatus, Symbol};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{SystemUse, SystemUseKind};
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::architecture_view::{
    build_backend_map, build_class, build_file, build_lineage_use, build_view,
};
use crate::support::{build_edge, build_snapshot, build_symbol};

/// `ClassPort.ts` 寫成實作 `port.ts`，用物件填進去的 `session.ts` 不寫
#[test]
fn an_object_literal_implementation_is_left_out_of_lineage() {
    let structural_use = SystemUse {
        structural: true,
        ..build_lineage_use("class:ts:web/session.ts", SystemUseKind::Implements)
    };
    let interface = build_class(
        "ts:web/port.ts",
        "web/port.ts",
        vec![
            structural_use,
            build_lineage_use("class:ts:web/ClassPort.ts", SystemUseKind::Implements),
        ],
    );
    let implementers = ["web/session.ts", "web/ClassPort.ts"].map(build_file);
    let classes = [vec![interface], implementers.to_vec()].concat();

    let view = build_view(build_backend_map(classes, Vec::new()));

    assert!(!view.lineage.contains_key("ts:web/session.ts"));
    assert_eq!(
        view.lineage["ts:web/ClassPort.ts"].implements,
        vec!["ts:web/port.ts"]
    );
}

/// 兩條關係都留著，物件填進去的那條另外標記，class 的那條不標
#[test]
fn an_object_literal_implementation_is_marked_structural_and_a_class_one_is_not() {
    const SAVE: &str = "ts:web/src/port.ts:SyncPort.save";
    const CLASS_SAVE: &str = "ts:web/src/ClassPort.ts:ClassPort.save";
    const CREATE_PORT: &str = "ts:web/src/session.ts:createPort";
    let structural_edge = Edge {
        resolution: EdgeResolution::Structural,
        ..build_edge(SAVE, CREATE_PORT, EdgeKind::Implements)
    };
    let mut snapshot = build_snapshot(
        [CLASS_SAVE, CREATE_PORT]
            .map(build_frontend_file_symbol)
            .to_vec(),
        vec![
            build_edge(SAVE, CLASS_SAVE, EdgeKind::Implements),
            structural_edge,
        ],
    );

    snapshot.projects = vec![ProjectEntry {
        path: "web/tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let flags_by_target: Vec<(String, bool)> = view
        .architecture
        .iter()
        .flat_map(|architecture| &architecture.map.projects)
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .filter(|class| class.key == "ts:web/src/port.ts")
        .flat_map(|class| &class.uses)
        .map(|class_use| (class_use.target.clone(), class_use.structural))
        .collect();

    assert_eq!(
        flags_by_target,
        [
            ("class:ts:web/src/ClassPort.ts".to_owned(), false),
            ("class:ts:web/src/session.ts".to_owned(), true),
        ]
    );
}

fn build_frontend_file_symbol(id: &str) -> Symbol {
    let mut symbol = build_symbol(id, "same");
    let path = id.trim_start_matches("ts:").split(':').next().unwrap_or(id);

    path.clone_into(&mut symbol.location.path);

    symbol
}
