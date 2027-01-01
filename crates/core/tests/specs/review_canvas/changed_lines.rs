//! 功能：MR 審核的畫布
//! 規則：改過的方法裡，只有改到的那幾行碰到的呼叫，才算走在改動路上

use digua_core::schema::{Edge, EdgeKind, Evidence};
use digua_core::view::{ReportExtensions, ReportInputs, compose_report_extensions};

use crate::fixtures::extensions::{
    INTERFACE_SAVE, ORDER_SERVICE_DIFF, SERVICE, build_inputs, build_shop_snapshot,
};
use crate::support::build_edge;

const VALIDATE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Validate(System.Int32)";

const AUDIT: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderAudit.Write(System.Int32)";

/// 改到驗證和存檔那兩行，這兩個呼叫算；沒改到的寫稽核記錄不算
#[test]
fn change_reach_keeps_only_calls_whose_lines_the_diff_touches() {
    let extensions = compose_service_change(vec![
        build_touched_edge(VALIDATE, &[9]),
        build_touched_edge(INTERFACE_SAVE, &[10]),
        build_touched_edge(AUDIT, &[7]),
    ]);

    assert_eq!(
        extensions.change_reach.get(SERVICE),
        Some(&vec![INTERFACE_SAVE.to_owned(), VALIDATE.to_owned()])
    );
}

/// 不知道呼叫寫在哪幾行時不下判斷，也不說改動沒碰到它
#[test]
fn change_reach_is_unknown_when_the_edges_carry_no_touch_lines() {
    let extensions = compose_service_change(vec![build_edge(SERVICE, AUDIT, EdgeKind::Calls)]);

    assert_eq!(extensions.change_reach.get(SERVICE), None);
}

fn build_touched_edge(to: &str, touch_lines: &[u32]) -> Edge {
    Edge {
        evidence: Some(Evidence {
            path: "api/Orders/OrderService.cs".to_owned(),
            line: touch_lines[0],
            touch_lines: touch_lines.to_vec(),
        }),
        ..build_edge(SERVICE, to, EdgeKind::Calls)
    }
}

fn compose_service_change(touched_edges: Vec<Edge>) -> ReportExtensions {
    let base = build_shop_snapshot();
    let mut head = build_shop_snapshot();

    for service in head
        .symbols
        .iter_mut()
        .filter(|symbol| symbol.id == SERVICE)
    {
        "changed".clone_into(&mut service.body_hash);
        service.location.start_line = 7;
        service.location.end_line = 11;
    }

    head.edges.retain(|edge| edge.from != SERVICE);
    head.edges.extend(touched_edges);

    compose_report_extensions(
        &base,
        &head,
        ReportInputs {
            repository_diff: ORDER_SERVICE_DIFF.to_owned(),
            ..build_inputs()
        },
    )
}
