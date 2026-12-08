use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use clap::Subcommand;
use digua_core::impact::TracedGraph;
use digua_core::query::{Note, TargetLookup, format_utc_timestamp, resolve_note_target};
use serde_json::json;

use crate::plain_text::render_answer;
use crate::report_folder::{load_head_snapshot, load_notes, save_notes};

const AMBIGUOUS_EXIT_CODE: u8 = 2;
const NOTE_ID_PREFIX: &str = "n";

/// `digua note`：在畫面上留筆記、列出、刪掉。
#[derive(Subcommand)]
pub enum NoteCommand {
    /// 新增一則筆記，掛在 symbol 名稱或 id、table:表名、card:卡片 id、或頁面與 API 的 route 上。
    Add {
        /// `digua analyze` 的輸出資料夾。
        #[arg(long)]
        report: PathBuf,
        /// 掛在哪裡：symbol 名稱或 id、table:orders、card:cs:Shop.OrderService、或 route。
        #[arg(long)]
        target: String,
        /// 筆記內容。
        #[arg(long)]
        text: String,
        /// 誰寫的。
        #[arg(long, default_value = "agent")]
        author: String,
    },
    /// 列出所有筆記。
    List {
        /// `digua analyze` 的輸出資料夾。
        #[arg(long)]
        report: PathBuf,
        /// 輸出格式：json 給 agent，text 給人看。
        #[arg(long, default_value = "json", value_parser = ["json", "text"])]
        format: String,
    },
    /// 刪掉一則筆記。
    Remove {
        /// `digua analyze` 的輸出資料夾。
        #[arg(long)]
        report: PathBuf,
        /// 筆記 id，例如 n1。
        id: String,
    },
}

impl NoteCommand {
    pub fn run(&self) -> Result<(String, u8), String> {
        match self {
            Self::Add {
                report,
                target,
                text,
                author,
            } => add_note(report, target, text, author),
            Self::List { report, format } => {
                let notes = load_notes(report)?;

                Ok((render_answer(&json!(notes), format), 0))
            }
            Self::Remove { report, id } => remove_note(report, id).map(|removed| (removed, 0)),
        }
    }
}

fn add_note(report: &Path, target: &str, text: &str, author: &str) -> Result<(String, u8), String> {
    let graph = TracedGraph::new(&load_head_snapshot(report)?);
    let note_target = match resolve_note_target(&graph, target) {
        TargetLookup::Found(note_target) => note_target,
        TargetLookup::Ambiguous(candidates) => {
            return Ok((
                json!({ "candidates": candidates }).to_string(),
                AMBIGUOUS_EXIT_CODE,
            ));
        }
        TargetLookup::Missing => return Err(format!("nothing in the report matches {target}")),
    };
    let mut notes = load_notes(report)?;
    let note = Note {
        id: create_note_id(&notes),
        target: note_target,
        text: text.to_owned(),
        author: author.to_owned(),
        created_at: format_utc_timestamp(read_clock_seconds()),
    };

    notes.push(note.clone());
    save_notes(report, &notes)?;

    Ok((json!(note).to_string(), 0))
}

fn remove_note(report: &Path, id: &str) -> Result<String, String> {
    let mut notes = load_notes(report)?;
    let before = notes.len();

    notes.retain(|note| note.id != id);

    if notes.len() == before {
        return Err(format!("no note has the id {id}"));
    }

    save_notes(report, &notes)?;

    Ok(json!({ "removed": id }).to_string())
}

fn create_note_id(notes: &[Note]) -> String {
    let highest = notes
        .iter()
        .filter_map(|note| note.id.strip_prefix(NOTE_ID_PREFIX)?.parse::<u32>().ok())
        .max()
        .unwrap_or(0);

    format!("{NOTE_ID_PREFIX}{}", highest + 1)
}

fn read_clock_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs())
}
