use std::path::{Component, Path};

use digua_core::trace::sql::SqlScript;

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
        let relative_path = entry_path.strip_prefix(tree_root).unwrap_or(&entry_path);

        if entry_path.is_dir() && !is_skipped_directory(&entry_path) {
            collect_migrations(tree_root, &entry_path, migrations)?;
        } else if is_migration_file(relative_path) {
            migrations.push(load_migration(&entry_path, relative_path)?);
        }
    }

    Ok(())
}

fn is_skipped_directory(directory: &Path) -> bool {
    directory
        .file_name()
        .is_some_and(|name| SKIPPED_DIRECTORIES.iter().any(|skipped| name == *skipped))
}

fn is_migration_file(relative_path: &Path) -> bool {
    let in_migrations_directory = relative_path
        .parent()
        .is_some_and(|directory| directory.components().any(is_migrations_directory));
    let is_sql = relative_path
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case(SQL_EXTENSION));

    in_migrations_directory && is_sql
}

fn is_migrations_directory(component: Component<'_>) -> bool {
    component
        .as_os_str()
        .eq_ignore_ascii_case(MIGRATIONS_DIRECTORY)
}

fn load_migration(file_path: &Path, relative_path: &Path) -> Result<SqlScript, String> {
    let text = std::fs::read_to_string(file_path)
        .map_err(|error| format!("{} could not be read: {error}", file_path.display()))?;
    let path_segments: Vec<String> = relative_path
        .components()
        .map(|component| component.as_os_str().to_string_lossy().into_owned())
        .collect();

    Ok(SqlScript {
        path: path_segments.join("/"),
        text,
    })
}

#[cfg(test)]
fn write_sql_files(tree_root: &Path, relative_paths: &[&str]) {
    for relative_path in relative_paths {
        let file_path = tree_root.join(relative_path);

        std::fs::create_dir_all(file_path.parent().unwrap()).unwrap();
        std::fs::write(file_path, "CREATE TABLE orders (id INT);").unwrap();
    }
}

#[cfg(test)]
fn list_loaded_paths(tree_root: &Path) -> Vec<String> {
    let mut loaded_paths: Vec<String> = load_migrations(tree_root)
        .unwrap()
        .into_iter()
        .map(|migration| migration.path)
        .collect();

    loaded_paths.sort();

    loaded_paths
}

/// 功能：讀出資料表結構
/// 規則：讀 `migrations` 資料夾裡的 SQL 檔，不分大小寫，也包含子資料夾
#[cfg(test)]
mod migration_folders_tests {
    use super::*;

    /// `backend/Migrations/Scripts/0219_drop.sql` 和 `db/migrations/V1__create.sql` 都會讀
    #[test]
    fn sql_anywhere_under_a_migrations_folder_of_any_case_is_loaded() {
        let workspace = tempfile::tempdir().unwrap();

        write_sql_files(
            workspace.path(),
            &[
                "backend/Migrations/Scripts/0219_drop.sql",
                "db/migrations/V1__create.sql",
            ],
        );

        assert_eq!(
            list_loaded_paths(workspace.path()),
            [
                "backend/Migrations/Scripts/0219_drop.sql",
                "db/migrations/V1__create.sql"
            ]
        );
    }

    /// `sql/report.sql` 和 `migrations/README.md` 都不讀
    #[test]
    fn files_outside_a_migrations_folder_or_not_sql_are_not_loaded() {
        let workspace = tempfile::tempdir().unwrap();

        write_sql_files(
            workspace.path(),
            &["sql/report.sql", "migrations/README.md"],
        );

        assert_eq!(list_loaded_paths(workspace.path()), Vec::<String>::new());
    }

    /// repo 外層的資料夾剛好叫 `migrations`，不算
    #[test]
    fn migrations_folder_above_the_tree_root_does_not_count() {
        let workspace = tempfile::tempdir().unwrap();
        let tree_root = workspace.path().join("migrations/head");

        write_sql_files(&tree_root, &["sql/report.sql"]);

        assert_eq!(list_loaded_paths(&tree_root), Vec::<String>::new());
    }
}

/// 功能：讀出資料表結構
/// 規則：`.git`、`node_modules`、`bin` 裡的 migration 不讀
#[cfg(test)]
mod skipped_folders_tests {
    use super::*;

    /// 這三個資料夾裡的 `migrations/V1__create.sql` 都不讀，只讀 `db/migrations` 那份
    #[test]
    fn migrations_inside_skipped_folders_are_not_loaded() {
        let workspace = tempfile::tempdir().unwrap();

        write_sql_files(
            workspace.path(),
            &[
                ".git/migrations/V1__create.sql",
                "backend/bin/migrations/V1__create.sql",
                "db/migrations/V1__create.sql",
                "node_modules/tool/migrations/V1__create.sql",
            ],
        );

        assert_eq!(
            list_loaded_paths(workspace.path()),
            ["db/migrations/V1__create.sql"]
        );
    }
}
