//! 功能：跟 origin 比對
//! 規則：照設定的間隔比對，設成 0 就不比

#![cfg(unix)]

use serde_json::Value;

use crate::fixtures::freshness::{analyze, build_branch_job, refresh_freshness};
use crate::fixtures::start_page_fixture::StartPageFixture;

/// 間隔設成 0 就不比對，但還是可以重新分析
#[test]
fn checks_stay_off_when_the_interval_is_zero() {
    let fixture = StartPageFixture::new().unwrap();

    fixture.add_origin().unwrap();

    let server = fixture
        .start_server_passing(&[], &["--freshness-interval", "0"])
        .unwrap();

    analyze(&server.address, &build_branch_job(&fixture)).unwrap();

    let off = refresh_freshness(&server.address).unwrap();

    assert_eq!(off["enabled"], false, "{off}");
    assert_eq!(off["checked_at"], Value::Null);
    assert!(off["rerun"].is_object(), "{off}");
}
