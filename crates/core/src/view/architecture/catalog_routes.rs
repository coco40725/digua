use std::cmp::Ordering;
use std::collections::HashMap;

use crate::schema::EntrypointKind;
use crate::view::architecture::route_reach::{RouteReach, format_hop_key};
use crate::view::architecture::{
    ArchitecturePath, CatalogRoute, PathHop, PathHopKind, RouteEnd, RouteEndKind, SystemClass,
    SystemEntrypoint,
};
use crate::view::compare_text;

const CLASS_TARGET_PREFIX: &str = "class:";

#[must_use]
pub fn list_catalog_routes(
    entry: &SystemEntrypoint,
    classes_by_key: &HashMap<&str, &SystemClass>,
    api_labels: &HashMap<String, String>,
) -> Vec<CatalogRoute> {
    if entry.kind == EntrypointKind::Page {
        return list_api_routes(entry, classes_by_key, api_labels);
    }

    list_end_routes(entry, classes_by_key)
}

fn list_api_routes(
    entry: &SystemEntrypoint,
    classes_by_key: &HashMap<&str, &SystemClass>,
    api_labels: &HashMap<String, String>,
) -> Vec<CatalogRoute> {
    let page_reach = RouteReach::walk(list_starts(entry), classes_by_key, true);
    let mut api_routes: Vec<CatalogRoute> = page_reach
        .requests
        .into_iter()
        .filter_map(|(request_key, request_trail)| {
            let label = api_labels.get(&request_key)?;

            Some(build_api_route(
                entry,
                classes_by_key,
                &request_key,
                label,
                request_trail,
            ))
        })
        .collect();

    api_routes.sort_by(|left, right| {
        right
            .writes
            .cmp(&left.writes)
            .then_with(|| compare_text(&left.label, &right.label))
    });

    api_routes
}

fn build_api_route(
    entry: &SystemEntrypoint,
    classes_by_key: &HashMap<&str, &SystemClass>,
    request_key: &str,
    label: &str,
    mut request_trail: Vec<PathHop>,
) -> CatalogRoute {
    if let Some(request_hop) = request_trail.last_mut() {
        label.clone_into(&mut request_hop.name);
    }

    let api_reach = RouteReach::walk(vec![request_trail.clone()], classes_by_key, false);
    let ends = sort_ends(api_reach.ends);
    let paths = if ends.is_empty() {
        vec![build_route_path(entry, &request_trail)]
    } else {
        ends.iter()
            .map(|(_, end_trail)| build_route_path(entry, end_trail))
            .collect()
    };

    CatalogRoute {
        key: format!("{}|{request_key}", entry.id),
        label: label.to_owned(),
        writes: ends.iter().any(|(end, _)| end.writes),
        end_kind: None,
        ends: ends.into_iter().map(|(end, _)| end).collect(),
        paths,
    }
}

fn list_end_routes(
    entry: &SystemEntrypoint,
    classes_by_key: &HashMap<&str, &SystemClass>,
) -> Vec<CatalogRoute> {
    let entry_reach = RouteReach::walk(list_starts(entry), classes_by_key, false);

    sort_ends(entry_reach.ends)
        .into_iter()
        .map(|(end, end_trail)| CatalogRoute {
            key: format!("{}|{}", entry.id, end.target),
            label: end.name.clone(),
            writes: end.writes,
            end_kind: Some(classify_end(&end)),
            paths: vec![build_route_path(entry, &end_trail)],
            ends: vec![end],
        })
        .collect()
}

fn list_starts(entry: &SystemEntrypoint) -> Vec<Vec<PathHop>> {
    let start_members: Vec<(&str, &str)> = if entry.renders.is_empty() {
        vec![(entry.class.as_str(), entry.member.as_str())]
    } else {
        entry
            .renders
            .iter()
            .map(|render| (render.class.as_str(), render.member.as_str()))
            .collect()
    };

    start_members
        .into_iter()
        .map(|(class_key, member)| {
            vec![PathHop {
                target: format!("{CLASS_TARGET_PREFIX}{class_key}"),
                member: Some(member.to_owned()),
                name: entry.label.clone(),
                kind: PathHopKind::Entry,
            }]
        })
        .collect()
}

fn sort_ends(mut ends: Vec<(RouteEnd, Vec<PathHop>)>) -> Vec<(RouteEnd, Vec<PathHop>)> {
    ends.sort_by(|(left, _), (right, _)| compare_ends(left, right));

    ends
}

fn compare_ends(left: &RouteEnd, right: &RouteEnd) -> Ordering {
    measure_end_rank(left)
        .cmp(&measure_end_rank(right))
        .then_with(|| compare_text(&left.name, &right.name))
}

fn measure_end_rank(end: &RouteEnd) -> u8 {
    if end.writes {
        return 0;
    }

    if end.is_table { 1 } else { 2 }
}

fn classify_end(end: &RouteEnd) -> RouteEndKind {
    if !end.is_table {
        return RouteEndKind::Service;
    }

    if end.writes {
        RouteEndKind::Write
    } else {
        RouteEndKind::Read
    }
}

fn build_route_path(entry: &SystemEntrypoint, trail: &[PathHop]) -> ArchitecturePath {
    let hop_keys: Vec<String> = trail.iter().map(format_hop_key).collect();

    ArchitecturePath {
        key: format!("route:{}|{}", entry.id, hop_keys.join(">")),
        hops: trail.to_vec(),
    }
}
