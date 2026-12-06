#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

use std::path::{Path, PathBuf};
use std::process::ExitCode;

const LINTED_DIRECTORIES: [&str; 2] = ["crates", "xtask"];

fn main() -> ExitCode {
    let command = std::env::args().nth(1).unwrap_or_default();

    if command != "lint" {
        eprintln!("用法：cargo xtask lint");

        return ExitCode::FAILURE;
    }

    run_lint()
}

fn run_lint() -> ExitCode {
    let workspace_root = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    let source_paths = collect_rust_sources(&workspace_root);
    let violation_count: usize = source_paths
        .iter()
        .map(|source_path| report_file(&workspace_root, source_path))
        .sum();

    if violation_count > 0 {
        eprintln!("xtask lint：{violation_count} 個違規");

        return ExitCode::FAILURE;
    }

    ExitCode::SUCCESS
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

fn report_file(workspace_root: &Path, source_path: &Path) -> usize {
    let relative_path = describe_relative_path(workspace_root, source_path);
    let Ok(text) = std::fs::read_to_string(source_path) else {
        eprintln!("{relative_path}：讀不到檔案");

        return 1;
    };
    let violations = xtask::lint_text(&relative_path, &text);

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
