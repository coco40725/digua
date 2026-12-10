use std::path::PathBuf;

use clap::Args;
use digua_core::graph::CodeGraph;
use digua_core::query::{
    SymbolMatch, build_view_graph_index, describe_symbol, find_route, find_symbols,
    list_seed_candidates, list_table_users,
};
use digua_core::trace::trace_symbol_reach;
use digua_core::ui_language::UiLanguage;
use serde_json::{Value, json};

use crate::plain_text::render_answer;
use crate::report_folder::load_view_data;

const AMBIGUOUS_EXIT_CODE: u8 = 2;

/// `digua query`: answer one question from the view data in a report folder.
#[derive(Args)]
pub struct QueryCommand {
    /// Question kind: symbol (docs, callers, callees), impact (entry points, tables), table (readers, writers),
    /// route, or search (seeds for digua view feature).
    #[arg(value_parser = ["symbol", "impact", "table", "route", "search"])]
    kind: String,
    /// A symbol name or full id, a table name, a route, or a search keyword.
    needle: String,
    /// The output folder of `digua analyze`.
    #[arg(long)]
    report: PathBuf,
    /// Output format: json for agents, text for people.
    #[arg(long, default_value = "json", value_parser = ["json", "text"])]
    format: String,
}

impl QueryCommand {
    pub fn run(&self, language: UiLanguage) -> Result<(String, u8), String> {
        let view_data = load_view_data(&self.report)?;

        if self.kind == "search" {
            let candidates = json!(list_seed_candidates(&view_data, &self.needle));

            return Ok((render_answer(&candidates, &self.format, language), 0));
        }

        let graph = build_view_graph_index(&view_data);
        let (answer, exit_code) = self.answer(&graph)?;

        Ok((render_answer(&answer, &self.format, language), exit_code))
    }

    fn answer(&self, graph: &CodeGraph) -> Result<(Value, u8), String> {
        match self.kind.as_str() {
            "symbol" => answer_symbol(graph, &self.needle),
            "impact" => answer_impact(graph, &self.needle),
            "table" => answer_table(graph, &self.needle).map(|answer| (answer, 0)),
            _ => answer_route(graph, &self.needle).map(|answer| (answer, 0)),
        }
    }
}

fn find_matches(graph: &CodeGraph, needle: &str) -> Result<Vec<SymbolMatch>, String> {
    let matches = find_symbols(graph, needle);

    if matches.is_empty() {
        return Err(format!("no symbol matches {needle}"));
    }

    Ok(matches)
}

fn answer_symbol(graph: &CodeGraph, needle: &str) -> Result<(Value, u8), String> {
    let matches = find_matches(graph, needle)?;
    let [only] = matches.as_slice() else {
        return Ok((json!({ "candidates": matches }), 0));
    };
    let description = describe_symbol(graph, &only.id);

    Ok((json!(description), 0))
}

fn answer_impact(graph: &CodeGraph, needle: &str) -> Result<(Value, u8), String> {
    let matches = find_matches(graph, needle)?;
    let [only] = matches.as_slice() else {
        return Ok((json!({ "candidates": matches }), AMBIGUOUS_EXIT_CODE));
    };
    let reach = trace_symbol_reach(&only.id, graph);
    let answer = json!({
        "symbol": only,
        "entrypoints": reach.entrypoints,
        "tables": reach.tables,
    });

    Ok((answer, 0))
}

fn answer_table(graph: &CodeGraph, table: &str) -> Result<Value, String> {
    let users = list_table_users(graph, table);

    if users.is_empty() {
        return Err(format!("no SQL in the head snapshot touches table {table}"));
    }

    Ok(json!(users))
}

fn answer_route(graph: &CodeGraph, route: &str) -> Result<Value, String> {
    let answer =
        find_route(graph, route).ok_or_else(|| format!("no page or API has the route {route}"))?;

    Ok(json!(answer))
}
