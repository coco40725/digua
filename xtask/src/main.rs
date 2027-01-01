#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

use std::path::{Path, PathBuf};
use std::process::ExitCode;

use xtask::parsed_source::ParsedSource;
use xtask::rules::test_specs::list_shared_rules;
use xtask::spec_catalog::SpecCatalog;
use xtask::spec_group::SpecGroup;

const LINTED_DIRECTORIES: [&str; 2] = ["crates", "xtask"];
const FEATURES_PATH: &str = "docs/test-specs/features.json";
const PENDING_PATH: &str = "docs/test-specs/pending.txt";

fn main() -> ExitCode {
    let command = std::env::args().nth(1).unwrap_or_default();

    match command.as_str() {
        "lint" => run_lint(),
        "specs" => show_specs(),
        _ => {
            eprintln!("用法：cargo xtask lint 或 cargo xtask specs");

            ExitCode::FAILURE
        }
    }
}

fn run_lint() -> ExitCode {
    let workspace_root = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    let Some(catalog) = load_catalog(&workspace_root) else {
        eprintln!("讀不懂 {FEATURES_PATH}");

        return ExitCode::FAILURE;
    };
    let source_paths = collect_rust_sources(&workspace_root);
    let file_violation_count: usize = source_paths
        .iter()
        .map(|source_path| report_file(&workspace_root, source_path, &catalog))
        .sum();
    let catalog_violations = list_catalog_violations(&workspace_root, &source_paths, &catalog);

    for message in &catalog_violations {
        eprintln!("[test_specs] {message}");
    }

    let violation_count = file_violation_count + catalog_violations.len();

    if violation_count > 0 {
        eprintln!("xtask lint：{violation_count} 個違規");

        return ExitCode::FAILURE;
    }

    ExitCode::SUCCESS
}

fn show_specs() -> ExitCode {
    let workspace_root = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    let groups = collect_spec_groups(&collect_rust_sources(&workspace_root));

    print!("{}", xtask::spec_outline::render_outline(&groups));

    ExitCode::SUCCESS
}

fn load_catalog(workspace_root: &Path) -> Option<SpecCatalog> {
    let features_text = std::fs::read_to_string(workspace_root.join(FEATURES_PATH)).ok()?;
    let pending_text =
        std::fs::read_to_string(workspace_root.join(PENDING_PATH)).unwrap_or_default();

    SpecCatalog::parse(&features_text, &pending_text)
}

fn list_catalog_violations(
    workspace_root: &Path,
    source_paths: &[PathBuf],
    catalog: &SpecCatalog,
) -> Vec<String> {
    let missing_files = catalog
        .list_pending()
        .filter(|path| !workspace_root.join(path).exists())
        .map(|path| format!("{PENDING_PATH} 列了不存在的檔案：{path}"));
    let shared_rules = list_shared_rules(&collect_spec_groups(source_paths))
        .into_iter()
        .map(|rule| format!("同一條規則掛在兩個功能底下：{rule}"));

    missing_files.chain(shared_rules).collect()
}

fn collect_spec_groups(source_paths: &[PathBuf]) -> Vec<SpecGroup> {
    source_paths
        .iter()
        .filter_map(|path| {
            let text = std::fs::read_to_string(path).ok()?;
            let source = ParsedSource::parse(&path.to_string_lossy(), &text);

            Some(SpecGroup::collect(&source))
        })
        .flatten()
        .collect()
}

fn collect_rust_sources(workspace_root: &Path) -> Vec<PathBuf> {
    let mut source_paths = Vec::new();

    for directory in LINTED_DIRECTORIES {
        walk_directory(&workspace_root.join(directory), &mut source_paths);
    }

    source_paths.sort();

    source_paths
}

fn walk_directory(directory: &Path, source_paths: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(directory) else {
        return;
    };

    for entry_path in entries.flatten().map(|entry| entry.path()) {
        if entry_path.is_dir() {
            walk_directory(&entry_path, source_paths);
        } else if entry_path
            .extension()
            .is_some_and(|extension| extension == "rs")
        {
            source_paths.push(entry_path);
        }
    }
}

fn report_file(workspace_root: &Path, source_path: &Path, catalog: &SpecCatalog) -> usize {
    let relative_path = describe_relative_path(workspace_root, source_path);
    let Ok(text) = std::fs::read_to_string(source_path) else {
        eprintln!("{relative_path}：讀不到檔案");

        return 1;
    };
    let violations = xtask::lint_file(&relative_path, &text, catalog);

    for violation in &violations {
        eprintln!(
            "{relative_path}:{}: [{}] {}",
            violation.line, violation.rule, violation.message
        );
    }

    violations.len()
}

fn describe_relative_path(workspace_root: &Path, source_path: &Path) -> String {
    let relative = source_path
        .strip_prefix(workspace_root)
        .unwrap_or(source_path);

    relative.to_string_lossy().replace('\\', "/")
}
