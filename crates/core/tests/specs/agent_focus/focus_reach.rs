//! 功能：agent 聚焦
//! 規則：從起點往下帶出資料表、往上帶出頁面、API 和排程，不相干的不帶

use std::collections::BTreeSet;

use digua_core::query::build_view_graph_index;
use digua_core::trace::trace_symbol_reach;
use digua_core::view::feature::walk_feature_subgraph;

use crate::fixtures::focus::{
    FORMATTER, NIGHTLY_JOB, ORDER_API, ORDER_REPOSITORY, PAGE_ROUTE, REPORT_TABLE, REPOSITORY,
    RESOLVER, SERVICE, build_reporting_snapshot, build_seed_focus, build_source_view, list_members,
};

/// 從報表服務出發，帶出 reports 資料表、報表 API 和夜間排程，訂單的 API 和查詢不會出現
#[test]
fn service_seed_expands_down_to_its_table_and_up_to_the_page_api_and_job() {
    let view = build_source_view(&build_reporting_snapshot());
    let focus = build_seed_focus(&view, &[SERVICE]);
    let members = list_members(&focus);

    for expected in [
        SERVICE,
        REPOSITORY,
        FORMATTER,
        REPORT_TABLE,
        RESOLVER,
        NIGHTLY_JOB,
    ] {
        assert!(members.contains(expected), "{expected}");
    }

    assert!(!members.contains(ORDER_REPOSITORY));
    assert!(!members.contains(ORDER_API));
}

/// 從 reports 資料表出發，一路往上找到 `/reports` 頁面
#[test]
fn table_seed_walks_up_through_the_code_that_reads_it() {
    let view = build_source_view(&build_reporting_snapshot());
    let focus = build_seed_focus(&view, &[REPORT_TABLE]);

    assert!(list_members(&focus).contains(PAGE_ROUTE));
    assert_eq!(focus.unreached, Vec::<String>::new());
}

/// 聚焦找到的入口，跟 `digua query impact` 回答的一樣
#[test]
fn entrypoints_above_a_symbol_seed_match_what_digua_query_impact_answers() {
    let view = build_source_view(&build_reporting_snapshot());
    let graph = build_view_graph_index(&view);

    for seed in [SERVICE, REPOSITORY, FORMATTER, ORDER_REPOSITORY] {
        let traced: BTreeSet<String> = trace_symbol_reach(seed, &graph)
            .entrypoints
            .into_iter()
            .map(|path| path.id)
            .collect();
        let walked: BTreeSet<String> = walk_feature_subgraph(&view, &[seed.to_owned()], None)
            .entrypoints
            .into_iter()
            .collect();

        assert_eq!(walked, traced, "{seed}");
    }
}
