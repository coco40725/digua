//! 給 agent 和人查詢的問題：找 symbol、影響範圍、誰讀寫一張表、symbol 的上下游、頁面或 API 的路線、相依地圖的一層、
//! 從起點長出的機制。

mod candidate_list;
mod channel_link;
mod dependency_answer;
mod dependency_lookup;
mod focus;
mod focus_builder;
mod focus_lookup;
mod focus_pick;
mod focus_request;
mod focus_role;
mod focus_target;
mod level_unit_answer;
mod mechanism;
mod mechanism_break;
mod mechanism_break_reason;
mod mechanism_builder;
mod mechanism_channel;
mod mechanism_index;
mod mechanism_seed;
mod mechanism_start;
mod mechanism_step;
mod mechanism_store;
mod mechanism_test;
mod mechanism_touch;
mod mechanism_tree;
mod mechanism_trigger;
mod mechanism_writer;
mod resolved_target;
mod route_answer;
mod seed_candidate;
mod seed_candidates;
mod symbol_description;
mod symbol_match;
mod table_user;
mod target_lookup;
mod tree_direction;
mod unresolved_reason;
mod unresolved_target;
mod utc_timestamp;
mod view_context;
mod view_graph_index;

pub use candidate_list::CandidateList;
pub use channel_link::is_linked_channel;
pub use dependency_answer::DependencyAnswer;
pub use dependency_lookup::{DependencyLookup, find_dependency_level};
pub use focus::{FOCUS_VERSION, Focus};
pub use focus_builder::{build_focus, resolve_focus_target};
pub use focus_lookup::FocusLookup;
pub use focus_pick::FocusPick;
pub use focus_request::FocusRequest;
pub use focus_role::FocusRole;
pub use focus_target::FocusTarget;
pub use level_unit_answer::LevelUnitAnswer;
pub use mechanism::Mechanism;
pub use mechanism_break::MechanismBreak;
pub use mechanism_break_reason::MechanismBreakReason;
pub use mechanism_builder::{answer_mechanism, build_mechanism};
pub use mechanism_channel::MechanismChannel;
pub use mechanism_index::MechanismIndex;
pub use mechanism_seed::MechanismSeed;
pub use mechanism_start::MechanismStart;
pub use mechanism_step::MechanismStep;
pub use mechanism_store::MechanismStore;
pub use mechanism_test::MechanismTest;
pub use mechanism_touch::MechanismTouch;
pub use mechanism_tree::walk_mechanism_tree;
pub use mechanism_trigger::MechanismTrigger;
pub use mechanism_writer::MechanismWriter;
pub use resolved_target::ResolvedTarget;
pub use route_answer::RouteAnswer;
pub use seed_candidate::SeedCandidate;
pub use seed_candidates::{SeedCandidates, list_seed_candidates};
pub use symbol_description::SymbolDescription;
pub use symbol_match::SymbolMatch;
pub use table_user::TableUser;
pub use target_lookup::TargetLookup;
pub use tree_direction::TreeDirection;
pub use unresolved_reason::UnresolvedReason;
pub use unresolved_target::UnresolvedTarget;
pub use utc_timestamp::format_utc_timestamp;
pub use view_context::ViewContext;
pub use view_graph_index::build_view_graph_index;

use std::collections::BTreeSet;

use crate::compare::ChangeKind;
use crate::graph::{CodeGraph, TableAliases};
use crate::schema::EntrypointKind;
use crate::trace::sql::{SqlOperation, parse_aliased_accesses};
use crate::trace::{
    PageRoute, TABLE_ID_PREFIX, list_symbol_tables, trace_entry_tree, trace_page_routes,
    trace_symbol_reach,
};
use crate::view::{ViewData, ViewNode};

const MAX_MATCHES: usize = 20;
const CARD_PREFIX: &str = "card:";

type NameRule = fn(&str, &str) -> bool;

const NAME_RULES: [NameRule; 3] = [
    |name, needle| name == needle,
    |name, needle| name.ends_with(&format!(".{needle}")),
    |name, needle| name.contains(needle),
];

#[must_use]
pub fn find_symbols(graph: &CodeGraph, needle: &str) -> Vec<SymbolMatch> {
    if let Some(symbol) = graph.symbols_by_id.get(needle) {
        return vec![SymbolMatch::from(symbol)];
    }

    let lowered = needle.to_lowercase();

    NAME_RULES
        .iter()
        .map(|rule| collect_matches(graph, &lowered, *rule))
        .find(|matches| !matches.is_empty())
        .unwrap_or_default()
}

fn collect_matches(graph: &CodeGraph, needle: &str, rule: NameRule) -> Vec<SymbolMatch> {
    let mut matches: Vec<SymbolMatch> = graph
        .symbols_by_id
        .values()
        .filter(|symbol| rule(&symbol.name.to_lowercase(), needle))
        .map(SymbolMatch::from)
        .collect();

    matches.sort_by(|left, right| left.name.cmp(&right.name));
    matches.truncate(MAX_MATCHES);

    matches
}

#[must_use]
pub fn list_table_users(graph: &CodeGraph, table: &str) -> Vec<TableUser> {
    let mut users: Vec<TableUser> = graph
        .sql_by_symbol
        .iter()
        .filter_map(|(symbol_id, statements)| find_table_user(graph, symbol_id, statements, table))
        .collect();

    users.sort_by(|left, right| left.symbol.name.cmp(&right.symbol.name));

    users
}

fn find_table_user(
    graph: &CodeGraph,
    symbol_id: &str,
    statements: &[String],
    table: &str,
) -> Option<TableUser> {
    let symbol = graph.symbols_by_id.get(symbol_id)?;
    let touching: Vec<&String> = statements
        .iter()
        .filter(|sql| is_touching_table(sql, table, &graph.table_aliases))
        .collect();
    let operations: BTreeSet<SqlOperation> = touching
        .iter()
        .flat_map(|sql| parse_aliased_accesses(sql, &graph.table_aliases))
        .filter(|access| is_same_table(&access.table, table))
        .map(|access| access.operation)
        .collect();
    let via = touching
        .iter()
        .find_map(|sql| graph.find_db_set(symbol_id, sql))
        .map(str::to_owned);

    (!operations.is_empty()).then(|| TableUser {
        symbol: SymbolMatch::from(symbol),
        operations: operations.into_iter().collect(),
        via,
        entrypoints: trace_symbol_reach(symbol_id, graph).entrypoints,
    })
}

fn resolve_table_name(graph: &CodeGraph, asked: &str) -> String {
    let matching: BTreeSet<String> = graph
        .sql_by_symbol
        .values()
        .flatten()
        .flat_map(|sql| parse_aliased_accesses(sql, &graph.table_aliases))
        .map(|access| access.table)
        .filter(|found| is_same_table(found, asked))
        .collect();

    match matching.into_iter().collect::<Vec<String>>().as_slice() {
        [only] => only.clone(),
        _ => asked.to_owned(),
    }
}

fn is_same_table(found: &str, asked: &str) -> bool {
    let unqualified = found.rsplit_once('.').map_or(found, |(_, name)| name);

    found.eq_ignore_ascii_case(asked)
        || (!asked.contains('.') && unqualified.eq_ignore_ascii_case(asked))
}

fn is_touching_table(sql: &str, table: &str, table_aliases: &TableAliases) -> bool {
    parse_aliased_accesses(sql, table_aliases)
        .iter()
        .any(|access| is_same_table(&access.table, table))
}

#[must_use]
pub fn describe_symbol(graph: &CodeGraph, id: &str) -> Option<SymbolDescription> {
    let symbol = graph.symbols_by_id.get(id)?;

    Some(SymbolDescription {
        symbol: SymbolMatch::from(symbol),
        doc: symbol.doc.clone(),
        callers: collect_neighbours(graph, graph.callers.list_callers(id)),
        callees: collect_neighbours(graph, graph.callees.list_callees(id)),
        tables: list_symbol_tables(id, graph),
    })
}

fn collect_neighbours(graph: &CodeGraph, neighbour_ids: &[String]) -> Vec<SymbolMatch> {
    let mut neighbours: Vec<SymbolMatch> = neighbour_ids
        .iter()
        .filter_map(|neighbour_id| graph.symbols_by_id.get(neighbour_id))
        .map(SymbolMatch::from)
        .collect();

    neighbours.sort_by(|left, right| left.name.cmp(&right.name));
    neighbours.dedup();

    neighbours
}

#[must_use]
pub fn find_route(graph: &CodeGraph, route: &str) -> Option<RouteAnswer> {
    let page = trace_page_routes(graph)
        .into_iter()
        .find(|page_route| page_route.route == route);

    match page {
        Some(page_route) => Some(build_page_answer(graph, page_route)),
        None => find_api_answer(graph, route),
    }
}

fn build_page_answer(graph: &CodeGraph, page: PageRoute) -> RouteAnswer {
    let entry_ids: BTreeSet<&String> = page
        .api_paths
        .iter()
        .flat_map(|api_path| &api_path.entry_ids)
        .collect();
    let trees = entry_ids
        .into_iter()
        .map(|entry_id| trace_entry_tree(entry_id, graph))
        .collect();

    RouteAnswer::Page { page, trees }
}

fn find_api_answer(graph: &CodeGraph, route: &str) -> Option<RouteAnswer> {
    let (entry_id, _) = graph.entrypoints_by_id.iter().find(|(_, entrypoint)| {
        entrypoint.kind != EntrypointKind::Page && entrypoint.route == route
    })?;

    Some(RouteAnswer::Api {
        tree: trace_entry_tree(entry_id, graph),
    })
}

#[must_use]
pub fn find_focus_target(graph: &CodeGraph, target: &str) -> TargetLookup {
    if let Some(table) = target.strip_prefix(TABLE_ID_PREFIX) {
        return TargetLookup::Found(FocusTarget::Table(resolve_table_name(graph, table)));
    }

    if let Some(card) = target.strip_prefix(CARD_PREFIX) {
        return TargetLookup::Found(FocusTarget::Card(card.to_owned()));
    }

    if find_route(graph, target).is_some() {
        return TargetLookup::Found(FocusTarget::Route(target.to_owned()));
    }

    let mut matches = find_symbols(graph, target);

    match matches.len() {
        0 => TargetLookup::Missing,
        1 => TargetLookup::Found(FocusTarget::Symbol(matches.remove(0).id)),
        _ => TargetLookup::Ambiguous(matches),
    }
}

/// 一個已經對到的目標落在 `ViewData` 的哪些節點：symbol 是它自己，資料表是表的節點，
/// 卡片是卡上的每個成員，route 是有這個 route 的每個入口；刪掉的節點不算。
#[must_use]
pub fn list_target_nodes(view: &ViewData, target: &FocusTarget) -> Vec<String> {
    let is_target = |node: &ViewNode| match target {
        FocusTarget::Symbol(id) => node.id == *id,
        FocusTarget::Table(table) => node.id == format!("{TABLE_ID_PREFIX}{table}"),
        FocusTarget::Card(card) => node.card == *card,
        FocusTarget::Route(route) => node
            .entrypoint
            .as_ref()
            .is_some_and(|entrypoint| entrypoint.route == *route),
    };

    view.nodes
        .iter()
        .filter(|node| node.change != Some(ChangeKind::Removed) && is_target(node))
        .map(|node| node.id.clone())
        .collect()
}
