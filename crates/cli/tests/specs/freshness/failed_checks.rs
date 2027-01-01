//! 功能：跟 origin 比對
//! 規則：比對失敗時顯示原因並提早重試，間隔逐次加倍，最長到平常的間隔

#![cfg(unix)]

use crate::fixtures::freshness::{analyze, build_branch_job, refresh_freshness};
use crate::fixtures::start_page_fixture::{StartPageFixture, run_git};

const SLOW_INTERVAL: &str = "300";

const FIRST_RETRY_SECONDS: u64 = 15;

/// 連不到 origin，顯示 git 的原因，並說 15 秒內會再試
#[test]
fn a_failed_fetch_is_unknown_with_git_s_reason_and_retried_before_the_interval() {
    let fixture = StartPageFixture::new().unwrap();

    fixture.add_origin().unwrap();

    let server = fixture
        .start_server_passing(&[], &["--freshness-interval", SLOW_INTERVAL])
        .unwrap();

    analyze(&server.address, &build_branch_job(&fixture)).unwrap();
    run_git(
        &fixture.repository,
        &["remote", "set-url", "origin", "/nowhere/origin.git"],
    )
    .unwrap();

    let unknown = refresh_freshness(&server.address).unwrap();

    assert_eq!(unknown["state"], "unknown", "{unknown}");
    assert!(
        unknown["error"]
            .as_str()
            .is_some_and(|reason| reason.contains("origin")),
        "{unknown}"
    );
    assert!(unknown["checked_at"].is_string(), "{unknown}");
    assert_eq!(unknown["failures"], 1, "{unknown}");
    assert!(
        unknown["retry_in_seconds"]
            .as_u64()
            .is_some_and(|seconds| (1..=FIRST_RETRY_SECONDS).contains(&seconds)),
        "{unknown}"
    );
}
