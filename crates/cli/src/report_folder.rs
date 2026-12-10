use std::path::{Path, PathBuf};

use digua_core::query::{Note, ViewContext};
use digua_core::view::{VIEW_DATA_VERSION, ViewData};

use crate::report_summary::VIEW_DATA_FILE;

const NOTES_FILE: &str = "notes.json";
const CONTEXT_FILE: &str = "context.json";
const VIEWS_DIRECTORY: &str = "views";
const VIEW_EXTENSION: &str = "json";
const MAX_VIEW_NAME_LENGTH: usize = 64;

pub fn ensure_view_name(name: &str) -> Result<(), String> {
    let is_allowed =
        |character: char| character.is_ascii_alphanumeric() || "-_".contains(character);

    if name.is_empty() || name.len() > MAX_VIEW_NAME_LENGTH || !name.chars().all(is_allowed) {
        return Err(format!(
            "view name {name:?} must be 1 to {MAX_VIEW_NAME_LENGTH} letters, digits, - or _"
        ));
    }

    Ok(())
}

pub fn save_view(report_directory: &Path, name: &str, view: &ViewData) -> Result<PathBuf, String> {
    ensure_view_name(name)?;

    let views_directory = report_directory.join(VIEWS_DIRECTORY);
    let view_path = views_directory.join(name).with_extension(VIEW_EXTENSION);
    let view_text = serde_json::to_string(view)
        .map_err(|error| format!("the view could not be serialized: {error}"))?;

    std::fs::create_dir_all(&views_directory).map_err(|error| {
        format!(
            "{} could not be created: {error}",
            views_directory.display()
        )
    })?;
    write_atomically(&view_path, &view_text)?;

    Ok(view_path)
}

pub fn list_view_names(report_directory: &Path) -> Result<Vec<String>, String> {
    let views_directory = report_directory.join(VIEWS_DIRECTORY);

    if !views_directory.exists() {
        return Ok(Vec::new());
    }

    let entries = std::fs::read_dir(&views_directory)
        .map_err(|error| format!("{} could not be listed: {error}", views_directory.display()))?;
    let mut view_names: Vec<String> = entries
        .filter_map(|entry| find_view_name(&entry.ok()?.path()))
        .collect();

    view_names.sort();

    Ok(view_names)
}

fn find_view_name(view_path: &Path) -> Option<String> {
    let is_view = view_path
        .extension()
        .is_some_and(|extension| extension == VIEW_EXTENSION);
    let name = view_path.file_stem()?.to_str()?;

    (is_view && ensure_view_name(name).is_ok()).then(|| name.to_owned())
}

pub fn load_view_text(report_directory: &Path, name: &str) -> Result<Option<String>, String> {
    ensure_view_name(name)?;

    let file_name = format!("{name}.{VIEW_EXTENSION}");

    load_report_text(&report_directory.join(VIEWS_DIRECTORY), &file_name)
}

pub fn load_view(report_directory: &Path, name: &str) -> Result<ViewData, String> {
    let view_text = load_view_text(report_directory, name)?
        .ok_or_else(|| format!("no view is named {name}"))?;

    serde_json::from_str(&view_text)
        .map_err(|error| format!("view {name} is not view data: {error}"))
}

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
