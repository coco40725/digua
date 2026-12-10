use std::path::{Path, PathBuf};

use clap::Subcommand;
use digua_core::query::{Note, TargetLookup, build_view_graph_index, resolve_note_target};
use digua_core::ui_language::UiLanguage;
use serde_json::json;

use crate::clock::read_utc_now;
use crate::plain_text::render_answer;
use crate::report_folder::{load_notes, load_view_data, save_notes};
use crate::report_locator::resolve_report_folder;

const AMBIGUOUS_EXIT_CODE: u8 = 2;
const NOTE_ID_PREFIX: &str = "n";

/// `digua note`: add, list or remove notes shown in the viewer.
#[derive(Subcommand)]
pub enum NoteCommand {
    /// Add a note to a symbol name or id, table:<name>, card:<card id>, or a page or API route.
    Add {
        /// The output folder of `digua analyze`; defaults to the report open in the running `digua serve`.
        #[arg(long)]
        report: Option<PathBuf>,
        /// Where the note goes: a symbol name or id, table:orders, card:cs:Shop.OrderService, or a route.
        #[arg(long)]
        target: String,
        /// The note text.
        #[arg(long)]
        text: String,
        /// Who wrote it.
        #[arg(long, default_value = "agent")]
        author: String,
    },
    /// List all notes.
    List {
        /// The output folder of `digua analyze`; defaults to the report open in the running `digua serve`.
        #[arg(long)]
        report: Option<PathBuf>,
        /// Output format: json for agents, text for people.
        #[arg(long, default_value = "json", value_parser = ["json", "text"])]
        format: String,
    },
    /// Remove a note.
    Remove {
        /// The output folder of `digua analyze`; defaults to the report open in the running `digua serve`.
        #[arg(long)]
        report: Option<PathBuf>,
        /// The note id, e.g. n1.
        id: String,
    },
}

impl NoteCommand {
    pub fn run(&self, language: UiLanguage) -> Result<(String, u8), String> {
        let report_folder = resolve_report_folder(self.report())?;

        match self {
            Self::Add {
                target,
                text,
                author,
                ..
            } => add_note(&report_folder, target, text, author),
            Self::List { format, .. } => {
                let notes = load_notes(&report_folder)?;

                Ok((render_answer(&json!(notes), format, language), 0))
            }
            Self::Remove { id, .. } => remove_note(&report_folder, id).map(|removed| (removed, 0)),
        }
    }

    fn report(&self) -> Option<&Path> {
        match self {
            Self::Add { report, .. } | Self::List { report, .. } | Self::Remove { report, .. } => {
                report.as_deref()
            }
        }
    }
}

fn add_note(report: &Path, target: &str, text: &str, author: &str) -> Result<(String, u8), String> {
    let graph = build_view_graph_index(&load_view_data(report)?);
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
        created_at: read_utc_now(),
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
