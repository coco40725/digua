//! 功能：相依地圖
//! 規則：線照程式寫的用到誰來畫，透過介面實際執行的實作不算

use crate::fixtures::dependency_map::describe_edges;
use crate::fixtures::interface_call::trace_changed_implementation;

/// API 呼叫 Core 的介面，實際跑 Infrastructure 的實作，這次也改了實作：地圖上沒有 API 到 Infrastructure 的線
#[test]
fn running_implementation_adds_no_line_to_the_map() {
    let (report, view) = trace_changed_implementation();
    let map = view.architecture.unwrap().dependencies;

    assert_eq!(report.touched_paths.len(), 1);
    assert_eq!(
        describe_edges(map.find_level(None).unwrap()),
        [
            "backend:Ims.Api > backend:Ims.Core (1)",
            "backend:Ims.Infrastructure > backend:Ims.Core (1)",
        ]
    );
}
