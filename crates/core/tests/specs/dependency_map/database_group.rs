//! 功能：相依地圖
//! 規則：資料庫永遠自己一組，引用再少也不會併進「其他」

use digua_core::schema::ExternalCallKind;

use crate::fixtures::dependency_map::{
    API_GET, SERVICE_LOAD, build_external_call, build_layered_backend, build_map,
};
use crate::support::build_db_access;

/// 8 個服務各用兩次、資料庫只讀一次：資料庫留著，服務留 5 組，其餘 3 個併進「其他」
#[test]
fn database_keeps_its_group_when_services_are_busier() {
    let mut snapshot = build_layered_backend();

    snapshot.external_calls = ["A", "B", "C", "D", "E", "F", "G", "H"]
        .iter()
        .flat_map(|service| [SERVICE_LOAD, API_GET].map(|from| (from, service)))
        .map(|(from, service)| build_external_call(from, service, ExternalCallKind::Queue))
        .collect();
    snapshot.db_access = vec![build_db_access(SERVICE_LOAD, "SELECT id FROM shop.orders")];

    let map = build_map(&snapshot);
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
            "database",
            "other"
        ]
    );
    assert_eq!(map.externals[6].members, ["F", "G", "H"]);
}
