//! 功能：本機伺服器的存取限制
//! 規則：伺服器只回應連到 `127.0.0.1` 和 `localhost` 的請求

use crate::fixtures::serve::{fetch_path, start_server};

/// 用外部主機名稱讀焦點會被拒絕；舊的 views 網址已經沒有了
#[test]
fn focus_endpoint_refuses_foreign_hosts_and_the_old_views_endpoint_is_gone() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server(report.path()).unwrap();
    let foreign = fetch_path(&server.address, "/api/focus", "attacker.example");
    let views = fetch_path(&server.address, "/api/views", &server.address);

    assert!(foreign.starts_with("HTTP/1.1 403"), "{foreign}");
    assert!(views.starts_with("HTTP/1.1 404"), "{views}");
}
