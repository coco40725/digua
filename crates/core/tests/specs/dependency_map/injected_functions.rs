//! 功能：相依地圖
//! 規則：前端把別的檔案的函式填進介面時，算「填的那個檔案」用到那個函式

use digua_core::schema::{Edge, EdgeKind, Evidence, ProjectEntry, ProjectStatus};

use crate::fixtures::dependency_types::{build_frontend_symbol, build_map, count_cycles};
use crate::support::{build_edge, build_snapshot};

const CHANGED_KEYS: &str = "ts:web/src/mock/memoryFormTypes.ts:MemoryFormDefinition.changedKeys";

const LIST_CHANGED: &str = "ts:web/src/eform/cellEdits.ts:listChangedCellKeys";

const CREATE_BACKEND: &str = "ts:web/src/mock/demoBackend.ts:createDemoBackend";

const READ_VALUE: &str = "ts:web/src/eform/cellEdits.ts:readCellValue";

/// mock 把 eform 的函式填進自己的介面，只畫 mock 連到 eform，沒有反方向的線，也沒有循環
#[test]
fn a_function_plugged_into_an_interface_is_used_by_the_file_that_plugs_it_in() {
    let plugged_in = Edge {
        evidence: Some(Evidence {
            path: "web/src/mock/demoBackend.ts".to_owned(),
            line: 63,
            touch_lines: Vec::new(),
        }),
        ..build_edge(CHANGED_KEYS, LIST_CHANGED, EdgeKind::Implements)
    };
    let symbols = [LIST_CHANGED, CREATE_BACKEND, READ_VALUE]
        .map(build_frontend_symbol)
        .to_vec();
    let mut snapshot = build_snapshot(
        symbols,
        vec![
            plugged_in,
            build_edge(CREATE_BACKEND, READ_VALUE, EdgeKind::Calls),
        ],
    );

    snapshot.projects = vec![ProjectEntry {
        path: "web/tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    let map = build_map(&snapshot);
    let root_edges: Vec<String> = map.find_level(None).map_or_else(Vec::new, |level| {
        level
            .edges
            .iter()
            .map(|edge| format!("{} > {} {:?}", edge.from, edge.to, edge.kinds))
            .collect()
    });

    assert_eq!(
        root_edges,
        ["frontend:mock > frontend:eform {Calls: 1, References: 1}"]
    );
    assert_eq!(count_cycles(&map), 0);
}
