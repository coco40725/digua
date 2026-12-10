use std::path::{Path, PathBuf};

use digua_core::query::{Focus, Note, ViewContext};
use digua_core::view::{VIEW_DATA_VERSION, ViewData};

use crate::report_summary::VIEW_DATA_FILE;

const NOTES_FILE: &str = "notes.json";
const CONTEXT_FILE: &str = "context.json";
pub const FOCUS_FILE: &str = "focus.json";

pub fn load_view_data(report_directory: &Path) -> Result<ViewData, String> {
    let view_data_path = report_directory.join(VIEW_DATA_FILE);
    let view_data_text = std::fs::read_to_string(&view_data_path).map_err(|error| {
        format!(
            "{} could not be read ({error}); run digua analyze with --out {} first",
            view_data_path.display(),
            report_directory.display()
        )
    })?;
    let view_data: ViewData = serde_json::from_str(&view_data_text).map_err(|error| {
        format!(
            "{} is not view data from this digua ({error}); run digua analyze again",
            view_data_path.display()
        )
    })?;

    ensure_view_data_version(&view_data, &view_data_path)?;

    Ok(view_data)
}

fn ensure_view_data_version(view_data: &ViewData, view_data_path: &Path) -> Result<(), String> {
    if view_data.version == VIEW_DATA_VERSION {
        return Ok(());
    }

    Err(format!(
        "{} has view data version {}, this digua reads version {VIEW_DATA_VERSION}; run digua analyze again",
        view_data_path.display(),
        view_data.version
    ))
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

pub fn find_focus(report_directory: &Path) -> Result<Option<Focus>, String> {
    let focus_path = report_directory.join(FOCUS_FILE);
    let Some(focus_text) = load_report_text(report_directory, FOCUS_FILE)? else {
        return Ok(None);
    };
    let focus = serde_json::from_str(&focus_text)
        .map_err(|error| format!("{} is not a focus: {error}", focus_path.display()))?;

    Ok(Some(focus))
}

pub fn save_focus(report_directory: &Path, focus: &Focus) -> Result<PathBuf, String> {
    let focus_path = report_directory.join(FOCUS_FILE);
    let focus_text = serde_json::to_string_pretty(focus)
        .map_err(|error| format!("focus could not be serialized: {error}"))?;

    write_atomically(&focus_path, &focus_text)?;

    Ok(focus_path)
}

pub fn remove_focus(report_directory: &Path) -> Result<PathBuf, String> {
    let focus_path = report_directory.join(FOCUS_FILE);

    if focus_path.exists() {
        std::fs::remove_file(&focus_path)
            .map_err(|error| format!("{} could not be removed: {error}", focus_path.display()))?;
    }

    Ok(focus_path)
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
