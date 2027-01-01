//! 功能：MR 審核的路徑
//! 規則：後端方法太多、沒有追完的路徑，會標成沒追完

use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::touched_paths::replace_bodies;
use crate::support::{build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const PAGE: &str = "ts:page:/orders";
const REQUEST: &str = "ts:OrdersRequest";
const QUERY: &str = "cs:Orders.Query";
const JOB: &str = "cs:Job.Run";
const FIRST_STEP: &str = "cs:Step0";

/// 排程往下 500 個方法，改了第一個：標成沒追完；只有 300 個就不標
#[test]
fn a_job_path_past_the_limit_is_marked() {
    assert_eq!(list_marks(&build_job(500), &build_changed(500)), [true]);
    assert_eq!(list_marks(&build_job(300), &build_changed(300)), [false]);
}

/// 頁面 `/orders` 打的 API 往下 500 個方法，也標成沒追完
#[test]
fn a_page_path_past_the_limit_is_marked() {
    let base = build_page(500);
    let head = replace_bodies(&base, &[FIRST_STEP]);

    assert_eq!(list_marks(&base, &head), [true]);
}

/// 新版把 500 個方法刪到只剩 300 個，刪掉的方法照舊版的路徑找，那條路徑仍標成沒追完；
/// 同時改了留下來的方法，新舊兩版併成一條，也一樣標
#[test]
fn a_path_found_in_the_old_version_keeps_its_mark() {
    assert_eq!(list_marks(&build_job(500), &build_job(300)), [true]);
    assert_eq!(list_marks(&build_job(500), &build_changed(300)), [true]);
}

fn list_marks(base: &Snapshot, head: &Snapshot) -> Vec<bool> {
    let report = trace_impact(base, head);
    let view = build_view_data(&report, (base, head), ReportExtensions::default());

    view.review
        .units
        .iter()
        .flat_map(|unit| &unit.paths)
        .map(|path| path.truncated)
        .collect()
}

fn build_changed(step_count: usize) -> Snapshot {
    replace_bodies(&build_job(step_count), &[FIRST_STEP])
}

fn build_job(step_count: usize) -> Snapshot {
    let mut snapshot = build_steps(JOB, step_count);

    snapshot
        .symbols
        .push(build_typed_entrypoint(JOB, "Job", EntrypointKind::Job));

    snapshot
}

fn build_page(step_count: usize) -> Snapshot {
    let mut snapshot = build_steps(QUERY, step_count);

    snapshot.symbols.extend([
        build_typed_entrypoint(PAGE, "/orders", EntrypointKind::Page),
        build_symbol(REQUEST, "same"),
        build_typed_entrypoint(QUERY, "Query.orders", EntrypointKind::Graphql),
    ]);
    snapshot.edges.extend([
        build_edge(PAGE, REQUEST, EdgeKind::Calls),
        build_edge(REQUEST, QUERY, EdgeKind::Requests),
    ]);

    snapshot
}

fn build_steps(entry_id: &str, step_count: usize) -> Snapshot {
    let step_ids: Vec<String> = (0..step_count)
        .map(|index| format!("cs:Step{index}"))
        .collect();
    let symbols = step_ids
        .iter()
        .map(|step_id| build_symbol(step_id, "same"))
        .collect();
    let callers = [entry_id]
        .into_iter()
        .chain(step_ids.iter().map(String::as_str));
    let edges = callers
        .zip(&step_ids)
        .map(|(caller, step_id)| build_edge(caller, step_id, EdgeKind::Calls))
        .collect();

    build_snapshot(symbols, edges)
}
