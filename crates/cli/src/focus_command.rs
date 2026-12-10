use std::path::{Path, PathBuf};

use clap::{ArgGroup, Args};
use digua_core::query::{
    Focus, FocusLookup, FocusRequest, FocusRole, build_focus, build_view_graph_index,
    resolve_focus_target,
};
use digua_core::view::ViewData;
use serde_json::{Value, json};

use crate::clock::read_utc_now;
use crate::report_folder::{load_view_data, remove_focus, save_focus};
use crate::report_locator::resolve_report_folder;

const AMBIGUOUS_EXIT_CODE: u8 = 2;

/// `digua focus`: tell the viewer what to focus on the architecture map.
#[derive(Args)]
#[command(group(ArgGroup::new("focus").required(true).multiple(true).args(["seeds", "show", "expand", "select", "clear"])))]
pub struct FocusCommand {
    /// The output folder of `digua analyze`, best architecture-only; defaults to the report
    /// open in the running `digua serve`.
    #[arg(long)]
    report: Option<PathBuf>,
    /// A starting point expanded up to pages, APIs and jobs and down to tables and services:
    /// a symbol, table:<name>, card:<card id> or a route. Repeatable.
    #[arg(long = "seed")]
    seeds: Vec<String>,
    /// A card to show as is, usually card:<card id>; any note target shows the cards it lands on. Repeat for more.
    #[arg(long)]
    show: Vec<String>,
    /// A member to show on its card, resolved like note targets. Repeat for more.
    #[arg(long)]
    expand: Vec<String>,
    /// A card or member to select; without --select the seeds are selected. Repeat for more.
    #[arg(long)]
    select: Vec<String>,
    /// The name the viewer shows for this focus.
    #[arg(long, default_value = "focus")]
    name: String,
    /// Remove the focus so the viewer shows the full map again.
    #[arg(long, conflicts_with_all = ["seeds", "show", "expand", "select"])]
    clear: bool,
}

impl FocusCommand {
    pub fn run(&self) -> Result<(String, u8), String> {
        let report_folder = resolve_report_folder(self.report.as_deref())?;

        if self.clear {
            let focus_path = remove_focus(&report_folder)?;
            let answer = json!({ "cleared": true, "path": focus_path.display().to_string() });

            return Ok((answer.to_string(), 0));
        }

        let request = FocusRequest {
            seeds: self.seeds.clone(),
            show: self.show.clone(),
            expand: self.expand.clone(),
            select: self.select.clone(),
        };

        run_focus(&report_folder, &self.name, request)
    }
}

fn run_focus(report: &Path, name: &str, request: FocusRequest) -> Result<(String, u8), String> {
    let view_data = load_view_data(report)?;

    if let Some(ambiguous) = ensure_targets(&view_data, &request)? {
        return Ok((ambiguous.to_string(), AMBIGUOUS_EXIT_CODE));
    }

    let focus = build_focus(&view_data, name, request, &read_utc_now());
    let focus_path = save_focus(report, &focus)?;
    let mut answer = describe_focus(&focus);

    answer["path"] = json!(focus_path.display().to_string());

    Ok((answer.to_string(), 0))
}

fn list_role_targets(request: &FocusRequest) -> Vec<(FocusRole, &String)> {
    let seeds = request.seeds.iter().map(|target| (FocusRole::Seed, target));
    let shown = request.show.iter().map(|target| (FocusRole::Show, target));
    let expanded = request
        .expand
        .iter()
        .map(|target| (FocusRole::Expand, target));
    let picked = request
        .select
        .iter()
        .map(|target| (FocusRole::Select, target));

    seeds.chain(shown).chain(expanded).chain(picked).collect()
}

fn ensure_targets(view_data: &ViewData, request: &FocusRequest) -> Result<Option<Value>, String> {
    let graph = build_view_graph_index(view_data);

    for (role, target) in list_role_targets(request) {
        match resolve_focus_target(view_data, &graph, target) {
            FocusLookup::Found(_) => {}
            FocusLookup::Ambiguous(candidates) => {
                return Ok(Some(
                    json!({ "target": target, "role": role, "candidates": candidates }),
                ));
            }
            FocusLookup::Missing => {
                return Err(format!(
                    "nothing in the report matches {target}; try digua query search"
                ));
            }
        }
    }

    Ok(None)
}

fn describe_focus(focus: &Focus) -> Value {
    json!({
        "name": focus.name,
        "head": focus.head,
        "card_count": focus.cards.len(),
        "member_count": focus.members.len(),
        "selected_count": focus.selected.len(),
        "unresolved": focus.unresolved,
        "unreached": focus.unreached,
        "truncated": focus.truncated,
        "node_limit": focus.node_limit,
        "cut_at": focus.cut_at,
    })
}
