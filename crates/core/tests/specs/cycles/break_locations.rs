//! 功能：循環相依
//! 規則：要拿掉的引用寫出檔案和行號，照行號排，每條線最多列 10 處

use digua_core::schema::{Edge, EdgeKind};

use crate::fixtures::cycle_breaks::{
    CORE_FIND, CORE_RULE, SERVICE_LOAD, SERVICE_PRICE, build_backend, build_located_edge,
    build_view, list_root_breaks,
};
use crate::support::build_edge;

/// 一條線有 12 筆引用，列出第 1 到第 10 行這 10 處，總數仍寫 12
#[test]
fn sites_are_sorted_by_line_and_capped() {
    let core_callers = list_methods("Ims.Core:M:Ims.Core.Rules.OrderRule.Check");
    let service_callers = list_methods("Ims.Service:M:Ims.Service.Pricing.PriceService.Compute");
    let mut symbol_ids: Vec<&str> = core_callers
        .iter()
        .chain(&service_callers)
        .map(String::as_str)
        .collect();
    let mut edges: Vec<Edge> = core_callers
        .iter()
        .zip((1..=12).rev())
        .map(|(caller, line)| build_located_edge(caller, SERVICE_PRICE, EdgeKind::Calls, line))
        .collect();

    symbol_ids.extend([SERVICE_PRICE, CORE_FIND]);
    edges.extend(
        service_callers
            .iter()
            .map(|caller| build_edge(caller, CORE_FIND, EdgeKind::Calls)),
    );
    edges.push(build_edge(SERVICE_PRICE, CORE_FIND, EdgeKind::References));

    let view = build_view(&build_backend(&symbol_ids, edges));
    let cycle_breaks = list_root_breaks(&view);
    let break_edge = &cycle_breaks[0].edges[0];
    let lines: Vec<u32> = break_edge.sites.iter().map(|site| site.line).collect();

    assert_eq!(break_edge.count, 12);
    assert_eq!(lines, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
}

/// 要拿掉的是「實作介面」時，寫成實作的那個方法用到介面的方法
#[test]
fn implementation_site_points_from_the_implementing_member() {
    let snapshot = build_backend(
        &[SERVICE_LOAD, SERVICE_PRICE, CORE_FIND, CORE_RULE],
        vec![
            build_edge(SERVICE_LOAD, CORE_FIND, EdgeKind::Calls),
            build_edge(SERVICE_PRICE, CORE_RULE, EdgeKind::Calls),
            build_located_edge(SERVICE_LOAD, CORE_RULE, EdgeKind::Implements, 7),
        ],
    );
    let view = build_view(&snapshot);
    let cycle_breaks = list_root_breaks(&view);
    let break_edge = &cycle_breaks[0].edges[0];

    assert_eq!(
        (break_edge.from.as_str(), break_edge.to.as_str()),
        ("backend:Ims.Core", "backend:Ims.Service")
    );
    assert_eq!(
        (
            break_edge.sites[0].from.as_str(),
            break_edge.sites[0].to.as_str()
        ),
        (CORE_RULE, SERVICE_LOAD)
    );
}

fn list_methods(prefix: &str) -> Vec<String> {
    (0..12).map(|index| format!("cs:{prefix}{index}")).collect()
}
