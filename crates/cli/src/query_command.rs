use std::path::{Path, PathBuf};

use clap::Args;
use digua_core::impact::{TracedGraph, trace_symbol_reach};
use digua_core::query::{SymbolMatch, describe_symbol, find_route, find_symbols, list_table_users};
use digua_core::schema::Snapshot;
use serde_json::{Value, json};

use crate::plain_text::render_plain_text;

const AMBIGUOUS_EXIT_CODE: u8 = 2;
const HEAD_SNAPSHOT_FILE: &str = "head-snapshot.json";

/// `digua query`：從報告資料夾的 head 快照回答一個問題。
#[derive(Args)]
pub struct QueryCommand {
    /// 問題種類：symbol（說明與上下游）、impact（往上的入口、往下的表）、table（誰讀寫這張表）、route（頁面或 API 的路線）。
    #[arg(value_parser = ["symbol", "impact", "table", "route"])]
    kind: String,
    /// symbol 的名稱或完整 id、表名、或 route。
    needle: String,
    /// `digua analyze` 的輸出資料夾。
    #[arg(long)]
    report: PathBuf,
    /// 輸出格式：json 給 agent，text 給人看。
    #[arg(long, default_value = "json", value_parser = ["json", "text"])]
    format: String,
}

impl QueryCommand {
    pub fn run(&self) -> Result<(String, u8), String> {
        let graph = TracedGraph::new(&load_head_snapshot(&self.report)?);
        let (answer, exit_code) = self.answer(&graph)?;
        let rendered = match self.format.as_str() {
            "text" => render_plain_text(&answer),
            _ => answer.to_string(),
        };

        Ok((rendered, exit_code))
    }

    fn answer(&self, graph: &TracedGraph) -> Result<(Value, u8), String> {
        match self.kind.as_str() {
            "symbol" => answer_symbol(graph, &self.needle),
            "impact" => answer_impact(graph, &self.needle),
            "table" => answer_table(graph, &self.needle).map(|answer| (answer, 0)),
            _ => answer_route(graph, &self.needle).map(|answer| (answer, 0)),
        }
    }
}

fn load_head_snapshot(report_directory: &Path) -> Result<Snapshot, String> {
    let snapshot_path = report_directory.join(HEAD_SNAPSHOT_FILE);
    let snapshot_text = std::fs::read_to_string(&snapshot_path).map_err(|error| {
        format!(
            "{} could not be read ({error}); run digua analyze with --out {} first",
            snapshot_path.display(),
            report_directory.display()
        )
    })?;

    serde_json::from_str(&snapshot_text)
        .map_err(|error| format!("{} is not a snapshot: {error}", snapshot_path.display()))
}

fn find_matches(graph: &TracedGraph, needle: &str) -> Result<Vec<SymbolMatch>, String> {
    let matches = find_symbols(graph, needle);

    if matches.is_empty() {
        return Err(format!("no symbol matches {needle}"));
    }

    Ok(matches)
}

fn answer_symbol(graph: &TracedGraph, needle: &str) -> Result<(Value, u8), String> {
    let matches = find_matches(graph, needle)?;
    let [only] = matches.as_slice() else {
        return Ok((json!({ "candidates": matches }), 0));
    };
    let description = describe_symbol(graph, &only.id);

    Ok((json!(description), 0))
}

fn answer_impact(graph: &TracedGraph, needle: &str) -> Result<(Value, u8), String> {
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

fn answer_table(graph: &TracedGraph, table: &str) -> Result<Value, String> {
    let users = list_table_users(graph, table);

    if users.is_empty() {
        return Err(format!("no SQL in the head snapshot touches table {table}"));
    }

    Ok(json!(users))
}

fn answer_route(graph: &TracedGraph, route: &str) -> Result<Value, String> {
    let answer =
        find_route(graph, route).ok_or_else(|| format!("no page or API has the route {route}"))?;

    Ok(json!(answer))
}
