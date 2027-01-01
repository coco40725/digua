//! 功能：相依地圖
//! 規則：群組太多時，引用最多的 6 組留著，其餘併成「其他」；只多出 1 組就不併

use digua_core::schema::ExternalCallKind;

use crate::fixtures::dependency_map::{
    API_GET, SERVICE_LOAD, build_external_call, build_layered_backend, build_map, find_edge,
};

/// 用到 8 個服務，A 到 F 各自一組，G 和 H 併進「其他」，2 筆引用都算在裡面
#[test]
fn services_beyond_the_six_busiest_groups_merge_into_other() {
    let mut snapshot = build_layered_backend();
    let services = ["A", "B", "C", "D", "E", "F", "G", "H"];

    snapshot.external_calls = services
        .iter()
        .map(|service| build_external_call(SERVICE_LOAD, service, ExternalCallKind::Queue))
        .collect();
    snapshot
        .external_calls
        .push(build_external_call(API_GET, "A", ExternalCallKind::Queue));

    let map = build_map(&snapshot);
    let other = map
        .externals
        .iter()
        .find(|group| group.id == "other")
        .unwrap();
    let group_ids: Vec<&str> = map
        .externals
        .iter()
        .map(|group| group.id.as_str())
        .collect();

    assert_eq!(
        group_ids,
        [
            "service:A",
            "service:B",
            "service:C",
            "service:D",
            "service:E",
            "service:F",
            "other"
        ]
    );
    assert_eq!(other.members, ["G", "H"]);
    assert_eq!(
        map.service_groups.get("external:G").map(String::as_str),
        Some("other")
    );
    assert_eq!(
        map.service_groups.get("external:A").map(String::as_str),
        Some("service:A")
    );
    assert_eq!(
        find_edge(
            map.find_level(None).unwrap(),
            "backend:Ims.Service",
            "other"
        )
        .map(|edge| edge.count),
        Some(2)
    );
}

/// 用到 7 個服務時，7 組都留著，沒有「其他」
#[test]
fn one_service_left_over_keeps_its_own_group() {
    let mut snapshot = build_layered_backend();

    snapshot.external_calls = ["A", "B", "C", "D", "E", "F", "G"]
        .iter()
        .map(|service| build_external_call(SERVICE_LOAD, service, ExternalCallKind::Queue))
        .collect();

    let map = build_map(&snapshot);

    assert!(map.externals.iter().all(|group| group.id != "other"));
    assert_eq!(map.externals.len(), 7);
}
