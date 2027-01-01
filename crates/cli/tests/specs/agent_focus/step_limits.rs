//! 功能：agent 聚焦
//! 規則：可以限制往上往下走幾步

use serde_json::json;

use crate::fixtures::focus::read_saved_focus;
use crate::fixtures::sample_report::{ORDER_LOAD, ORDER_SAVE, UPDATE_API, run_digua, write_report};

/// 下指令加 `--depth 1`，orders 離起點 2 步所以不帶出來，步數也記在存下的聚焦裡
#[test]
fn depth_flag_limits_seed_hops_and_records_depth_in_request() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &[
            "focus",
            "--seed",
            "OrderService.Load",
            "--depth",
            "1",
            "--name",
            "shallow",
        ],
    )
    .unwrap();
    let saved = read_saved_focus(report.path());

    assert_eq!(output.status.code(), Some(0));
    assert_eq!(saved["request"]["depth"], 1);
    assert_eq!(
        saved["members"],
        json!([UPDATE_API, ORDER_SAVE, ORDER_LOAD])
    );
}
