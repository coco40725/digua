use std::path::Path;

use digua_core::query::{Note, ViewContext};
use digua_core::schema::Snapshot;

const HEAD_SNAPSHOT_FILE: &str = "head-snapshot.json";
const NOTES_FILE: &str = "notes.json";
const CONTEXT_FILE: &str = "context.json";

pub fn load_head_snapshot(report_directory: &Path) -> Result<Snapshot, String> {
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

pub fn load_notes(report_directory: &Path) -> Result<Vec<Note>, String> {
    let notes_path = report_directory.join(NOTES_FILE);

    if !notes_path.exists() {
        return Ok(Vec::new());
    }

    let notes_text = std::fs::read_to_string(&notes_path)
        .map_err(|error| format!("{} could not be read: {error}", notes_path.display()))?;

    serde_json::from_str(&notes_text)
        .map_err(|error| format!("{} is not a list of notes: {error}", notes_path.display()))
}

pub fn save_notes(report_directory: &Path, notes: &[Note]) -> Result<(), String> {
    let notes_text = serde_json::to_string_pretty(notes)
        .map_err(|error| format!("notes could not be serialized: {error}"))?;

    write_atomically(&report_directory.join(NOTES_FILE), &notes_text)
}

pub fn find_context(report_directory: &Path) -> Result<Option<ViewContext>, String> {
    let context_path = report_directory.join(CONTEXT_FILE);

    if !context_path.exists() {
        return Ok(None);
    }

    let context_text = std::fs::read_to_string(&context_path)
        .map_err(|error| format!("{} could not be read: {error}", context_path.display()))?;
    let context = serde_json::from_str(&context_text)
        .map_err(|error| format!("{} is not a view context: {error}", context_path.display()))?;

    Ok(Some(context))
}

pub fn save_context(report_directory: &Path, context: &ViewContext) -> Result<(), String> {
    let context_text = serde_json::to_string_pretty(context)
        .map_err(|error| format!("view context could not be serialized: {error}"))?;

    write_atomically(&report_directory.join(CONTEXT_FILE), &context_text)
}

pub fn load_report_text(
    report_directory: &Path,
    file_name: &str,
) -> Result<Option<String>, String> {
    let file_path = report_directory.join(file_name);

    if !file_path.exists() {
        return Ok(None);
    }

    std::fs::read_to_string(&file_path)
        .map(Some)
        .map_err(|error| format!("{} could not be read: {error}", file_path.display()))
}

fn write_atomically(file_path: &Path, file_text: &str) -> Result<(), String> {
    let staging_path = file_path.with_extension("json.tmp");

    std::fs::write(&staging_path, file_text)
        .map_err(|error| format!("{} could not be written: {error}", staging_path.display()))?;

    std::fs::rename(&staging_path, file_path)
        .map_err(|error| format!("{} could not be replaced: {error}", file_path.display()))
}
