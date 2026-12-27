use std::collections::HashMap;

use crate::schema::EntrypointKind;
use crate::view::architecture::catalog_routes::list_catalog_routes;
use crate::view::architecture::system_graph::describe_entrypoint_kind;
use crate::view::architecture::test_location::is_test_location;
use crate::view::architecture::{CallMap, CatalogEntry, CatalogSection, SystemEntrypoint};
use crate::view::compare_text;

const GRAPHQL_ROOT_PREFIXES: [&str; 3] = ["Query.", "Mutation.", "Subscription."];

#[must_use]
pub fn build_entry_catalog(call_map: &CallMap) -> Vec<CatalogEntry> {
    let api_labels = map_api_labels(&call_map.entrypoints);
    let mut catalog: Vec<CatalogEntry> = call_map
        .entrypoints
        .iter()
        .map(|entry| build_catalog_entry(entry, call_map, &api_labels))
        .collect();

    catalog.sort_by(|left, right| {
        left.is_test
            .cmp(&right.is_test)
            .then_with(|| compare_text(&left.label, &right.label))
    });

    catalog
}

fn map_api_labels(entrypoints: &[SystemEntrypoint]) -> HashMap<String, String> {
    entrypoints
        .iter()
        .filter(|entry| find_section(entry) == Some(CatalogSection::Api))
        .map(|entry| {
            let member_key = format!("class:{}#{}", entry.class, entry.member);

            (member_key, entry.label.clone())
        })
        .collect()
}

fn find_section(entry: &SystemEntrypoint) -> Option<CatalogSection> {
    match entry.kind {
        EntrypointKind::Page => Some(CatalogSection::Page),
        EntrypointKind::Http | EntrypointKind::Grpc => Some(CatalogSection::Api),
        EntrypointKind::Job | EntrypointKind::Main => Some(CatalogSection::Job),
        EntrypointKind::Graphql => is_graphql_root(&entry.label).then_some(CatalogSection::Api),
    }
}

fn is_graphql_root(label: &str) -> bool {
    GRAPHQL_ROOT_PREFIXES
        .iter()
        .any(|prefix| label.starts_with(prefix))
}

fn build_catalog_entry(
    entry: &SystemEntrypoint,
    call_map: &CallMap,
    api_labels: &HashMap<String, String>,
) -> CatalogEntry {
    let is_test = entry.kind == EntrypointKind::Page
        && call_map
            .classes_by_key
            .get(entry.class.as_str())
            .is_some_and(|class| is_test_location(&class.path));

    CatalogEntry {
        key: format!("{}:{}", describe_entrypoint_kind(entry.kind), entry.label),
        kind: entry.kind,
        label: entry.label.clone(),
        section: find_section(entry),
        is_test,
        routes: list_catalog_routes(entry, call_map, api_labels),
    }
}
