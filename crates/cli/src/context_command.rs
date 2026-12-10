use std::path::PathBuf;

use clap::Args;
use digua_core::ui_language::UiLanguage;
use serde_json::json;

use crate::plain_text::render_answer;
use crate::report_folder::find_context;

/// `digua context`：viewer 目前在看什麼；畫面沒開時 mode 是 null。
#[derive(Args)]
pub struct ContextCommand {
    /// `digua analyze` 的輸出資料夾。
    #[arg(long)]
    report: PathBuf,
    /// 輸出格式：json 給 agent，text 給人看。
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
