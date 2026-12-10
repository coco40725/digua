use std::path::PathBuf;

use clap::Args;
use digua_core::ui_language::UiLanguage;
use serde_json::json;

use crate::plain_text::render_answer;
use crate::report_folder::find_context;

/// `digua context`: what the viewer shows right now; mode is null when no viewer is open.
#[derive(Args)]
pub struct ContextCommand {
    /// The output folder of `digua analyze`.
    #[arg(long)]
    report: PathBuf,
    /// Output format: json for agents, text for people.
    #[arg(long, default_value = "json", value_parser = ["json", "text"])]
    format: String,
}

impl ContextCommand {
    pub fn run(&self, language: UiLanguage) -> Result<(String, u8), String> {
        let context = find_context(&self.report)?;
        let answer = context.map_or_else(|| json!({ "mode": null }), |shown| json!(shown));

        Ok((render_answer(&answer, &self.format, language), 0))
    }
}
