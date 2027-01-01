use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet};

use crate::schema::{EntrypointKind, ExternalCall};
use crate::trace::{
    BackendTree, GraphEdge, ImpactReport, TABLE_ID_PREFIX, TableImpact, TouchedPath,
    TouchedPathKind,
};
use crate::view::architecture::is_test_location;
use crate::view::review::{
    PathCards, ReviewChange, ReviewPath, ReviewUnit, ReviewUnitKind, UnitSources, is_written_table,
    list_edge_tables, merge_tables,
};
use crate::view::{ViewEdge, ViewEdgeKind, ViewGraph, ViewNode, compare_text, format_symbol_name};

const EXTERNAL_PREFIX: &str = "external:";

/// 依被碰到的路徑組出頁面與 API 的審查單元：頁面單元在前，各自照測試、改動數、寫入的表、標題排。
#[must_use]
pub fn build_review_units(
    report: &ImpactReport,
    graph: &ViewGraph,
    sources: &UnitSources,
) -> Vec<ReviewUnit> {
    let review_keys = map_review_keys(&sources.review_changes);
    let lookups = UnitLookups {
        edges_by_id: graph
            .edges
            .iter()
            .map(|edge| (edge.id.clone(), edge.clone()))
            .collect(),
        trees_by_entry: report
            .backend_trees
            .iter()
            .map(|tree| (tree.entry_id.clone(), tree.clone()))
            .collect(),
        change_symbols: review_keys.keys().cloned().collect(),
        review_keys,
        external_calls: sources.external_calls.clone(),
    };
    let groups = group_touched_paths(&merge_touched_paths(&report.touched_paths), graph);
    let mut units: Vec<ReviewUnit> = groups
        .into_iter()
        .map(|(unit_key, touched_paths)| build_unit(&unit_key, &touched_paths, (&lookups, graph)))
        .collect();

    units.sort_by(compare_units);

    units
}

struct UnitLookups {
    edges_by_id: BTreeMap<String, ViewEdge>,
    trees_by_entry: BTreeMap<String, BackendTree>,
    review_keys: BTreeMap<String, String>,
    change_symbols: BTreeSet<String>,
    external_calls: Vec<ExternalCall>,
}

fn map_review_keys(review_changes: &[ReviewChange]) -> BTreeMap<String, String> {
    review_changes
        .iter()
        .flat_map(|change| {
            change
                .symbol_ids
                .iter()
                .map(|symbol_id| (symbol_id.clone(), change.key.clone()))
        })
        .collect()
}

fn merge_touched_paths(touched_paths: &[TouchedPath]) -> Vec<TouchedPath> {
    let mut merged: Vec<(String, TouchedPath)> = Vec::new();

    for touched in touched_paths {
        let merge_key = format!(
            "{}|{}|{}",
            describe_path_kind(touched.kind),
            touched.page_id.as_deref().unwrap_or(""),
            touched.route
        );

        match merged
            .iter_mut()
            .find(|(known_key, _)| *known_key == merge_key)
        {
            Some((_, known)) => merge_touched_path(known, touched),
            None => merged.push((merge_key, touched.clone())),
        }
    }

    merged.into_iter().map(|(_, touched)| touched).collect()
}

fn merge_touched_path(known: &mut TouchedPath, touched: &TouchedPath) {
    extend_unique(&mut known.entry_ids, &touched.entry_ids);
    extend_unique(&mut known.change_ids, &touched.change_ids);
    extend_unique(&mut known.frontend_edges, &touched.frontend_edges);
    extend_unique(&mut known.backend_edges, &touched.backend_edges);
    known.truncated |= touched.truncated;
}

fn extend_unique<T: PartialEq + Clone>(known: &mut Vec<T>, added: &[T]) {
    for item in added {
        if !known.contains(item) {
            known.push(item.clone());
        }
    }
}

/// 路徑種類寫在 key 裡的樣子：`api`、`screen`、`entry`。
#[must_use]
pub fn describe_path_kind(kind: TouchedPathKind) -> &'static str {
    match kind {
        TouchedPathKind::Api => "api",
        TouchedPathKind::Screen => "screen",
        TouchedPathKind::Entry => "entry",
    }
}

fn describe_entrypoint_kind(kind: EntrypointKind) -> &'static str {
    match kind {
        EntrypointKind::Http => "http",
        EntrypointKind::Graphql => "graphql",
        EntrypointKind::Grpc => "grpc",
        EntrypointKind::Job => "job",
        EntrypointKind::Main => "main",
        EntrypointKind::Page => "page",
    }
}

fn describe_unit_key(touched: &TouchedPath, graph: &ViewGraph) -> String {
    if let Some(page_id) = &touched.page_id {
        let route = graph
            .find_node(page_id)
            .and_then(|node| node.entrypoint.as_ref())
            .map_or(page_id.as_str(), |entrypoint| entrypoint.route.as_str());

        return format!("page:{route}");
    }

    let entry_kind = touched
        .entry_ids
        .first()
        .and_then(|entry_id| graph.find_node(entry_id)?.entrypoint.as_ref())
        .map_or("entry", |entrypoint| {
            describe_entrypoint_kind(entrypoint.kind)
        });

    format!("{entry_kind}:{}", touched.route)
}

fn group_touched_paths(
    touched_paths: &[TouchedPath],
    graph: &ViewGraph,
) -> Vec<(String, Vec<TouchedPath>)> {
    let mut groups: Vec<(String, Vec<TouchedPath>)> = Vec::new();

    for touched in touched_paths {
        let unit_key = describe_unit_key(touched, graph);

        match groups
            .iter_mut()
            .find(|(known_key, _)| *known_key == unit_key)
        {
            Some((_, group)) => group.push(touched.clone()),
            None => groups.push((unit_key, vec![touched.clone()])),
        }
    }

    groups
}

fn list_path_edges<'lookups>(
    touched: &TouchedPath,
    lookups: &'lookups UnitLookups,
) -> Vec<&'lookups ViewEdge> {
    let tree_edges = touched
        .entry_ids
        .iter()
        .filter_map(|entry_id| lookups.trees_by_entry.get(entry_id))
        .flat_map(|tree| &tree.edges);
    let mut graph_edges: Vec<&GraphEdge> = Vec::new();

    for edge in touched
        .frontend_edges
        .iter()
        .chain(tree_edges)
        .chain(&touched.backend_edges)
    {
        if !graph_edges.contains(&edge) {
            graph_edges.push(edge);
        }
    }

    graph_edges
        .into_iter()
        .filter_map(|edge| {
            let edge_id = ViewEdge::new(&edge.from, &edge.to, edge.kind.into()).id;

            lookups.edges_by_id.get(&edge_id)
        })
        .collect()
}

fn list_path_symbols(touched: &TouchedPath, path_edges: &[&ViewEdge]) -> Vec<String> {
    let edge_ends = path_edges
        .iter()
        .flat_map(|edge| [edge.from.clone(), edge.to.clone()]);
    let mut symbol_ids: Vec<String> = Vec::new();

    for node_id in edge_ends
        .chain(touched.change_ids.iter().cloned())
        .chain(touched.entry_ids.iter().cloned())
    {
        if !node_id.starts_with(TABLE_ID_PREFIX) && !symbol_ids.contains(&node_id) {
            symbol_ids.push(node_id);
        }
    }

    symbol_ids
}

fn list_external_edges<'lookups>(
    symbol_ids: &[String],
    lookups: &'lookups UnitLookups,
) -> Vec<&'lookups ViewEdge> {
    let mut external_edges: Vec<&ViewEdge> = Vec::new();

    for call in lookups
        .external_calls
        .iter()
        .filter(|call| symbol_ids.contains(&call.from))
    {
        let edge_id = ViewEdge::new(
            &call.from,
            &format!("{EXTERNAL_PREFIX}{}", call.service),
            ViewEdgeKind::External,
        )
        .id;
        let edge = lookups.edges_by_id.get(&edge_id);

        if let Some(found) = edge.filter(|found| !external_edges.contains(found)) {
            external_edges.push(found);
        }
    }

    external_edges
}

fn list_change_keys(change_ids: &[String], lookups: &UnitLookups) -> Vec<String> {
    let mut change_keys: Vec<String> = Vec::new();

    for change_id in change_ids {
        let change_key = lookups.review_keys.get(change_id).unwrap_or(change_id);

        if !change_keys.iter().any(|known| known == change_key) {
            change_keys.push(change_key.to_owned());
        }
    }

    change_keys
}

fn build_path(
    unit_key: &str,
    touched: &TouchedPath,
    (lookups, graph): (&UnitLookups, &ViewGraph),
) -> ReviewPath {
    let path_edges = list_path_edges(touched, lookups);
    let symbol_ids = list_path_symbols(touched, &path_edges);
    let drawn_edges: Vec<&ViewEdge> = path_edges
        .iter()
        .copied()
        .chain(list_external_edges(&symbol_ids, lookups))
        .collect();
    let path_cards = PathCards::measure(&symbol_ids, &drawn_edges, graph, &lookups.change_symbols);
    let names = symbol_ids
        .iter()
        .map(|symbol_id| describe_step_name(symbol_id, graph))
        .collect();

    ReviewPath {
        key: format!(
            "{unit_key}|{}|{}",
            describe_path_kind(touched.kind),
            touched.route
        ),
        kind: touched.kind,
        label: touched.route.clone(),
        change_keys: list_change_keys(&touched.change_ids, lookups),
        names,
        edges: drawn_edges.iter().map(|edge| edge.id.clone()).collect(),
        symbol_ids,
        card_depths: path_cards.depths,
        anchor_cards: path_cards.anchors,
        collapse_cards: path_cards.collapse_cards,
        truncated: touched.truncated,
    }
}

fn describe_step_name(symbol_id: &str, graph: &ViewGraph) -> String {
    let name = graph
        .find_node(symbol_id)
        .map_or(symbol_id, |node| node.name.as_str());

    format_symbol_name(symbol_id, name)
}

fn list_path_tables(touched: &TouchedPath, lookups: &UnitLookups) -> Vec<TableImpact> {
    let tree_tables: Vec<TableImpact> = touched
        .entry_ids
        .iter()
        .filter_map(|entry_id| lookups.trees_by_entry.get(entry_id))
        .flat_map(|tree| tree.tables.iter().cloned())
        .collect();
    let known_tables: BTreeSet<String> = tree_tables
        .iter()
        .map(|table| table.table.clone())
        .collect();
    let edge_tables = list_edge_tables(&list_path_edges(touched, lookups));
    let unknown_tables = edge_tables
        .into_iter()
        .filter(|table| !known_tables.contains(&table.table));
    let path_tables: Vec<TableImpact> = tree_tables.iter().cloned().chain(unknown_tables).collect();

    merge_tables(&path_tables)
}

fn compare_paths(left: &ReviewPath, right: &ReviewPath) -> Ordering {
    let is_screen = |path: &ReviewPath| path.kind == TouchedPathKind::Screen;

    is_screen(left)
        .cmp(&is_screen(right))
        .then_with(|| right.change_keys.len().cmp(&left.change_keys.len()))
        .then_with(|| compare_text(&left.label, &right.label))
}

fn find_entry_node<'view>(
    first: Option<&TouchedPath>,
    graph: &'view ViewGraph,
) -> Option<&'view ViewNode> {
    let first = first?;
    let entry_id = first.page_id.as_ref().or_else(|| first.entry_ids.first())?;

    graph.find_node(entry_id)
}

fn build_unit(
    unit_key: &str,
    touched_paths: &[TouchedPath],
    (lookups, graph): (&UnitLookups, &ViewGraph),
) -> ReviewUnit {
    let first = touched_paths.first();
    let is_page = first.is_some_and(|touched| touched.page_id.is_some());
    let entry_node = find_entry_node(first, graph);
    let entry_route = entry_node
        .and_then(|node| node.entrypoint.as_ref())
        .map(|entrypoint| entrypoint.route.clone());
    let first_route = first.map_or_else(|| unit_key.to_owned(), |touched| touched.route.clone());
    let mut paths: Vec<ReviewPath> = touched_paths
        .iter()
        .map(|touched| build_path(unit_key, touched, (lookups, graph)))
        .collect();
    let unit_tables: Vec<TableImpact> = touched_paths
        .iter()
        .flat_map(|touched| list_path_tables(touched, lookups))
        .collect();

    paths.sort_by(compare_paths);

    let change_keys = collect_unit_change_keys(&paths);

    ReviewUnit {
        key: unit_key.to_owned(),
        kind: if is_page {
            ReviewUnitKind::Page
        } else {
            ReviewUnitKind::Api
        },
        title: if is_page {
            entry_route.unwrap_or(first_route)
        } else {
            first_route
        },
        entry_kind: entry_node
            .and_then(|node| node.entrypoint.as_ref())
            .map(|entrypoint| entrypoint.kind)
            .or(is_page.then_some(EntrypointKind::Page)),
        is_test: is_page
            && entry_node
                .and_then(|node| node.location.as_ref())
                .is_some_and(|location| is_test_location(&location.path)),
        change_keys,
        tables: merge_tables(&unit_tables),
        paths,
    }
}

fn collect_unit_change_keys(paths: &[ReviewPath]) -> Vec<String> {
    let mut change_keys: Vec<String> = Vec::new();

    for path in paths {
        extend_unique(&mut change_keys, &path.change_keys);
    }

    change_keys
}

fn compare_units(left: &ReviewUnit, right: &ReviewUnit) -> Ordering {
    let count_writes = |unit: &ReviewUnit| {
        unit.tables
            .iter()
            .filter(|table| is_written_table(table))
            .count()
    };

    left.kind
        .cmp(&right.kind)
        .then_with(|| left.is_test.cmp(&right.is_test))
        .then_with(|| right.change_keys.len().cmp(&left.change_keys.len()))
        .then_with(|| count_writes(right).cmp(&count_writes(left)))
        .then_with(|| compare_text(&left.title, &right.title))
}
