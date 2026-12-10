use std::path::PathBuf;

use clap::Args;
use digua_core::ui_language::UiLanguage;
use serde_json::json;

use crate::plain_text::render_answer;
use crate::report_folder::find_context;
use crate::report_locator::resolve_report_folder;

/// `digua context`: what the viewer shows right now and which report it is; mode is null when no viewer is open.
#[derive(Args)]
pub struct ContextCommand {
    /// The output folder of `digua analyze`; defaults to the report open in the running `digua serve`.
    #[arg(long)]
    report: Option<PathBuf>,
    /// Output format: json for agents, text for people.
    #[arg(long, default_value = "json", value_parser = ["json", "text"])]
    format: String,
}

impl ContextCommand {
    pub fn run(&self, language: UiLanguage) -> Result<(String, u8), String> {
        let report_folder = resolve_report_folder(self.report.as_deref())?;
        let context = find_context(&report_folder)?;
        let mut answer = context.map_or_else(|| json!({ "mode": null }), |shown| json!(shown));

        answer["report"] = json!(report_folder.display().to_string());

        Ok((render_answer(&answer, &self.format, language), 0))
    }
}
