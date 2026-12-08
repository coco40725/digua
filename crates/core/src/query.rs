//! 給 agent 和人查詢的問題：找 symbol、影響範圍、誰讀寫一張表、symbol 的上下游、頁面或 API 的路線。

mod symbol_description;
mod symbol_match;
mod table_user;

pub use symbol_description::SymbolDescription;
pub use symbol_match::SymbolMatch;
pub use table_user::TableUser;

use std::collections::BTreeSet;

use crate::impact::{TracedGraph, list_symbol_tables, trace_symbol_reach};
use crate::sql::{SqlOperation, parse_table_accesses};

const MAX_MATCHES: usize = 20;

type NameRule = fn(&str, &str) -> bool;

const NAME_RULES: [NameRule; 3] = [
    |name, needle| name == needle,
    |name, needle| name.ends_with(&format!(".{needle}")),
    |name, needle| name.contains(needle),
];

#[must_use]
pub fn find_symbols(graph: &TracedGraph, needle: &str) -> Vec<SymbolMatch> {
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

fn collect_matches(graph: &TracedGraph, needle: &str, rule: NameRule) -> Vec<SymbolMatch> {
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
pub fn list_table_users(graph: &TracedGraph, table: &str) -> Vec<TableUser> {
    let mut users: Vec<TableUser> = graph
        .sql_by_symbol
        .iter()
        .filter_map(|(symbol_id, statements)| find_table_user(graph, symbol_id, statements, table))
        .collect();

    users.sort_by(|left, right| left.symbol.name.cmp(&right.symbol.name));

    users
}

fn find_table_user(
    graph: &TracedGraph,
    symbol_id: &str,
    statements: &[String],
    table: &str,
) -> Option<TableUser> {
    let symbol = graph.symbols_by_id.get(symbol_id)?;
    let touching: Vec<&String> = statements
        .iter()
        .filter(|sql| is_touching_table(sql, table))
        .collect();
    let operations: BTreeSet<SqlOperation> = touching
        .iter()
        .flat_map(|sql| parse_table_accesses(sql))
        .filter(|access| access.table.eq_ignore_ascii_case(table))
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

fn is_touching_table(sql: &str, table: &str) -> bool {
    parse_table_accesses(sql)
        .iter()
        .any(|access| access.table.eq_ignore_ascii_case(table))
}

#[must_use]
pub fn describe_symbol(graph: &TracedGraph, id: &str) -> Option<SymbolDescription> {
    let symbol = graph.symbols_by_id.get(id)?;

    Some(SymbolDescription {
        symbol: SymbolMatch::from(symbol),
        doc: symbol.doc.clone(),
        callers: collect_neighbours(graph, graph.callers.list_callers(id)),
        callees: collect_neighbours(graph, graph.callees.list_callees(id)),
        tables: list_symbol_tables(id, graph),
    })
}

fn collect_neighbours(graph: &TracedGraph, neighbour_ids: &[String]) -> Vec<SymbolMatch> {
    let mut neighbours: Vec<SymbolMatch> = neighbour_ids
        .iter()
        .filter_map(|neighbour_id| graph.symbols_by_id.get(neighbour_id))
        .map(SymbolMatch::from)
        .collect();

    neighbours.sort_by(|left, right| left.name.cmp(&right.name));
    neighbours.dedup();

    neighbours
}
