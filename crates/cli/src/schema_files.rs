use std::path::Path;

use digua_core::sql::SqlScript;

const MIGRATIONS_DIRECTORY: &str = "migrations";
const SQL_EXTENSION: &str = "sql";
const SKIPPED_DIRECTORIES: [&str; 3] = [".git", "node_modules", "bin"];

pub fn load_schema_dump(dump_path: &Path) -> Result<SqlScript, String> {
    let text = std::fs::read_to_string(dump_path)
        .map_err(|error| format!("{} could not be read: {error}", dump_path.display()))?;

    Ok(SqlScript {
        path: dump_path.display().to_string(),
        text,
    })
}

pub fn load_migrations(tree_root: &Path) -> Result<Vec<SqlScript>, String> {
    let mut migrations: Vec<SqlScript> = Vec::new();

    collect_migrations(tree_root, tree_root, &mut migrations)?;

    Ok(migrations)
}

fn collect_migrations(
    tree_root: &Path,
    directory: &Path,
    migrations: &mut Vec<SqlScript>,
) -> Result<(), String> {
    let entries = std::fs::read_dir(directory)
        .map_err(|error| format!("{} could not be listed: {error}", directory.display()))?;

    for entry in entries.flatten() {
        let entry_path = entry.path();

        if entry_path.is_dir() && !is_skipped_directory(&entry_path) {
            collect_migrations(tree_root, &entry_path, migrations)?;
        } else if is_migration_file(&entry_path) {
            migrations.push(load_migration(tree_root, &entry_path)?);
        }
    }

    Ok(())
}

fn is_skipped_directory(directory: &Path) -> bool {
    directory
        .file_name()
        .is_some_and(|name| SKIPPED_DIRECTORIES.iter().any(|skipped| name == *skipped))
}

fn is_migration_file(file_path: &Path) -> bool {
    let in_migrations_directory = file_path
        .parent()
        .and_then(Path::file_name)
        .is_some_and(|name| name == MIGRATIONS_DIRECTORY);
    let is_sql = file_path
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case(SQL_EXTENSION));

    in_migrations_directory && is_sql
}

fn load_migration(tree_root: &Path, file_path: &Path) -> Result<SqlScript, String> {
    let text = std::fs::read_to_string(file_path)
        .map_err(|error| format!("{} could not be read: {error}", file_path.display()))?;
    let relative_path = file_path.strip_prefix(tree_root).unwrap_or(file_path);
    let path_segments: Vec<String> = relative_path
        .components()
        .map(|component| component.as_os_str().to_string_lossy().into_owned())
        .collect();

    Ok(SqlScript {
        path: path_segments.join("/"),
        text,
    })
}
