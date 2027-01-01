//! 功能：相依地圖
//! 規則：類別實作介面時，線從實作的專案指向介面所在的專案

use digua_core::view::architecture::SystemUseKind;

use crate::fixtures::dependency_map::{build_layered_backend, build_map, find_edge};

/// Infrastructure 實作 Core 的介面，線從 Infrastructure 指向 Core，沒有反過來的線
#[test]
fn implementation_points_from_the_implementing_project_to_the_interface() {
    let map = build_map(&build_layered_backend());
    let root = map.find_level(None).unwrap();
    let implementation = find_edge(root, "backend:Ims.Infrastructure", "backend:Ims.Core").unwrap();

    assert_eq!(
        implementation.kinds.get(&SystemUseKind::Implements),
        Some(&1)
    );
    assert_eq!(
        find_edge(root, "backend:Ims.Core", "backend:Ims.Infrastructure"),
        None
    );
}
