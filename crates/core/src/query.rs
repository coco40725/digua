//! 給 agent 和人查詢的問題：找 symbol、影響範圍、誰讀寫一張表、symbol 的上下游、頁面或 API 的路線。

mod symbol_match;

pub use symbol_match::SymbolMatch;

use crate::impact::TracedGraph;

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
