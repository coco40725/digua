use std::path::PathBuf;

use clap::Args;
use digua_core::graph::CodeGraph;
use digua_core::query::{
    DependencyLookup, MechanismSeed, SymbolMatch, build_mechanism, build_view_graph_index,
    describe_symbol, find_dependency_level, find_route, find_symbols, list_seed_candidates,
    list_table_users,
};
use digua_core::trace::trace_symbol_reach;
use digua_core::ui_language::UiLanguage;
use digua_core::view::ViewData;
use serde_json::{Value, json};

use crate::mechanism_text::render_mechanism;
use crate::plain_text::render_answer;
use crate::report_folder::load_view_data;
use crate::report_locator::resolve_report_folder;

const AMBIGUOUS_EXIT_CODE: u8 = 2;

/// `digua query`: answer one question from the view data in a report folder.
#[derive(Args)]
pub struct QueryCommand {
    /// Question kind: symbol, impact, table, route, search (seeds for digua focus),
    /// deps (the dependency map), or mechanism (storage and events grown from seeds).
    #[arg(value_parser = ["symbol", "impact", "table", "route", "search", "deps", "mechanism"])]
    kind: String,
    /// A symbol, table, route, keyword, or deps unit (none for the top level); for mechanism,
    /// seeds split by spaces: kind:<kind>, channel:<text>, symbol:<text>.
    needle: Option<String>,
    /// The output folder of `digua analyze`; defaults to the report open in the running `digua serve`.
    #[arg(long)]
    report: Option<PathBuf>,
    /// Output format: json for agents, text for people.
    #[arg(long, default_value = "json", value_parser = ["json", "text"])]
    format: String,
}

impl QueryCommand {
    pub fn run(&self, language: UiLanguage) -> Result<(String, u8), String> {
        let report_folder = resolve_report_folder(self.report.as_deref())?;
        let view_data = load_view_data(&report_folder)?;

        if self.kind == "mechanism" {
            return self.answer_mechanism(&view_data, language);
        }

        let (answer, exit_code) = self.answer(&view_data)?;

        Ok((render_answer(&answer, &self.format, language), exit_code))
    }

    fn answer_mechanism(
        &self,
        view_data: &ViewData,
        language: UiLanguage,
    ) -> Result<(String, u8), String> {
        let seed_text = self.needle.as_deref().ok_or_else(|| {
            "digua query mechanism needs seeds, e.g. \"kind:connectivity channel:draft\"".to_owned()
        })?;
        let seeds = seed_text
            .split_whitespace()
            .map(MechanismSeed::parse)
            .collect::<Result<Vec<MechanismSeed>, String>>()?;
        let graph = build_view_graph_index(view_data);
        let mechanism = build_mechanism(view_data, &graph, &seeds);

        if self.format == "text" {
            return Ok((render_mechanism(&mechanism, language), 0));
        }

        Ok((json!(mechanism).to_string(), 0))
    }

    fn answer(&self, view_data: &ViewData) -> Result<(Value, u8), String> {
        if self.kind == "deps" {
            return answer_dependencies(view_data, self.needle.as_deref());
        }

        let needle = self
            .needle
            .as_deref()
            .ok_or_else(|| format!("digua query {} needs a name to look up", self.kind))?;

        if self.kind == "search" {
            return Ok((json!(list_seed_candidates(view_data, needle)), 0));
        }

        let graph = build_view_graph_index(view_data);

        answer_graph(&self.kind, &graph, needle)
    }
}

fn answer_graph(kind: &str, graph: &CodeGraph, needle: &str) -> Result<(Value, u8), String> {
    match kind {
        "symbol" => answer_symbol(graph, needle),
        "impact" => answer_impact(graph, needle),
        "table" => answer_table(graph, needle).map(|answer| (answer, 0)),
        _ => answer_route(graph, needle).map(|answer| (answer, 0)),
    }
}

fn answer_dependencies(view_data: &ViewData, unit: Option<&str>) -> Result<(Value, u8), String> {
    match find_dependency_level(view_data, unit) {
        DependencyLookup::Found(answer) => Ok((json!(answer), 0)),
        DependencyLookup::Ambiguous(units) => {
            Ok((json!({ "candidates": units }), AMBIGUOUS_EXIT_CODE))
        }
        DependencyLookup::Leaf(class) => Err(format!(
            "{} is a class and has no level below it; ask digua query symbol about its members",
            class.name
        )),
        DependencyLookup::Missing => Err(unit.map_or_else(
            || "this report has no dependency map; analyze the repo again".to_owned(),
            |name| format!("no project, package, folder or namespace is called {name}"),
        )),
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
