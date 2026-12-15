use std::path::{Path, PathBuf};

const MAX_SCAN_DEPTH: usize = 6;
const MAX_READ_BYTES: u64 = 256 * 1024;
const SKIPPED_DIRS: &[&str] = &[
    ".git",
    "node_modules",
    "target",
    "bin",
    "obj",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".vs",
    ".idea",
    "vendor",
];

/// 被分析的 repo 裡一個要看的檔案：實際路徑、檔名、相對 repo 根目錄的路徑；建置輸出、套件、版控資料夾不看。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RepoFile {
    pub path: PathBuf,
    pub name: String,
    pub relative_path: String,
}

impl RepoFile {
    pub fn list(tree_root: &Path) -> Vec<Self> {
        let mut files = Vec::new();

        collect_directory((tree_root, tree_root), 0, &mut files);

        files
    }

    pub fn load_text(&self) -> Option<String> {
        load_small_text(&self.path)
    }
}

pub fn load_small_text(path: &Path) -> Option<String> {
    let metadata = std::fs::metadata(path).ok()?;

    if metadata.len() > MAX_READ_BYTES {
        return None;
    }

    std::fs::read_to_string(path).ok()
}

fn collect_directory(
    (tree_root, directory): (&Path, &Path),
    depth: usize,
    files: &mut Vec<RepoFile>,
) {
    if depth > MAX_SCAN_DEPTH {
        return;
    }

    let Ok(entries) = std::fs::read_dir(directory) else {
        return;
    };

    for entry in entries.flatten() {
        collect_entry((tree_root, &entry.path()), depth, files);
    }
}

fn collect_entry((tree_root, path): (&Path, &Path), depth: usize, files: &mut Vec<RepoFile>) {
    let Some(name) = path.file_name().and_then(|file| file.to_str()) else {
        return;
    };

    if path.is_dir() {
        if !SKIPPED_DIRS.contains(&name) {
            collect_directory((tree_root, path), depth + 1, files);
        }

        return;
    }

    let Ok(relative) = path.strip_prefix(tree_root) else {
        return;
    };

    files.push(RepoFile {
        path: path.to_path_buf(),
        name: name.to_owned(),
        relative_path: relative.to_string_lossy().replace('\\', "/"),
    });
}
