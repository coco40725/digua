use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::git::load_file_at_commit;
use crate::report_source::ReportSource;

const MAX_SOURCE_BYTES: usize = 1_048_576;
const MAX_SNIPPET_LINES: usize = 800;

/// 從報告對應的 repo 讀出一段唯讀原始碼（1-based 行號），給 viewer 的細節抽屜預覽。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SourceSnippet {
    pub path: String,
    pub start_line: usize,
    pub end_line: usize,
    pub total_lines: usize,
    pub truncated: bool,
    pub lines: Vec<String>,
}

impl SourceSnippet {
    pub fn load(
        report_directory: &Path,
        opened_repository: Option<&Path>,
        relative_path: &str,
        requested_range: Option<(usize, usize)>,
    ) -> Result<Self, (u16, String)> {
        if !is_safe_relative_path(relative_path) {
            return Err((400, "invalid source file path".to_owned()));
        }

        let (repository, head_sha) = resolve_source_origin(report_directory, opened_repository)?;
        let content = load_source_text(&repository, head_sha.as_deref(), relative_path)?;

        slice_source_text(relative_path, &content, requested_range)
    }
}

fn is_safe_relative_path(relative_path: &str) -> bool {
    let has_forbidden = relative_path.is_empty()
        || relative_path.starts_with('/')
        || relative_path.contains(['\\', '\0', ':']);

    if has_forbidden {
        return false;
    }

    relative_path
        .split('/')
        .all(|segment| !segment.is_empty() && segment != "." && segment != "..")
}

fn resolve_source_origin(
    report_directory: &Path,
    opened_repository: Option<&Path>,
) -> Result<(PathBuf, Option<String>), (u16, String)> {
    let source = ReportSource::find(report_directory).map_err(|message| (500, message))?;
    let source_repository = source.as_ref().and_then(|known| known.repository.clone());
    let repository = opened_repository
        .map(Path::to_path_buf)
        .or(source_repository)
        .ok_or_else(|| {
            (
                404,
                "this report does not record its repository path".to_owned(),
            )
        })?;
    let head_sha = source
        .map(|known| known.head_sha)
        .filter(|sha| !sha.is_empty());

    Ok((repository, head_sha))
}

fn load_source_text(
    repository: &Path,
    head_sha: Option<&str>,
    relative_path: &str,
) -> Result<String, (u16, String)> {
    if let Some(revision) = head_sha {
        let from_commit =
            load_file_at_commit(repository, revision, relative_path).map_err(|msg| (500, msg))?;

        if let Some(content) = from_commit {
            return Ok(content);
        }
    }

    load_working_file(repository, relative_path)
}

fn load_working_file(repository: &Path, relative_path: &str) -> Result<String, (u16, String)> {
    let canonical_repo = std::fs::canonicalize(repository)
        .map_err(|error| (404, format!("repository could not be opened: {error}")))?;
    let target = repository.join(relative_path);
    let canonical_file = std::fs::canonicalize(&target)
        .map_err(|_| (404, format!("{relative_path} was not found")))?;

    if !canonical_file.starts_with(&canonical_repo) {
        return Err((403, "path escapes the repository".to_owned()));
    }

    let bytes = std::fs::read(&canonical_file)
        .map_err(|error| (500, format!("{relative_path} could not be read: {error}")))?;

    if bytes.len() > MAX_SOURCE_BYTES {
        return Err((413, "file is too large to preview".to_owned()));
    }

    if bytes.contains(&0) {
        return Err((415, "binary files cannot be previewed".to_owned()));
    }

    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

fn slice_source_text(
    relative_path: &str,
    content: &str,
    requested_range: Option<(usize, usize)>,
) -> Result<SourceSnippet, (u16, String)> {
    if content.len() > MAX_SOURCE_BYTES {
        return Err((413, "file is too large to preview".to_owned()));
    }

    if content.contains('\0') {
        return Err((415, "binary files cannot be previewed".to_owned()));
    }

    let all_lines: Vec<&str> = content.lines().collect();
    let total_lines = all_lines.len();
    let (start_line, end_line, truncated) = compute_line_bounds(total_lines, requested_range);
    let lines = if total_lines == 0 {
        Vec::new()
    } else {
        all_lines[(start_line - 1)..end_line]
            .iter()
            .map(|line| (*line).to_owned())
            .collect()
    };

    Ok(SourceSnippet {
        path: relative_path.to_owned(),
        start_line,
        end_line,
        total_lines,
        truncated,
        lines,
    })
}

fn compute_line_bounds(
    total_lines: usize,
    requested_range: Option<(usize, usize)>,
) -> (usize, usize, bool) {
    if total_lines == 0 {
        return (1, 0, false);
    }

    let (raw_start, raw_end) = requested_range.unwrap_or((1, total_lines));
    let start_line = raw_start.clamp(1, total_lines);
    let desired_end = raw_end.clamp(start_line, total_lines);
    let capped_end = desired_end.min(start_line + MAX_SNIPPET_LINES - 1);

    (start_line, capped_end, capped_end < desired_end)
}

/// 功能：本機伺服器的存取限制
/// 規則：預覽原始碼只能讀 repo 裡的檔案
#[cfg(test)]
mod snippet_paths_tests {
    use super::*;

    /// 要求讀 `/etc/passwd` 或 `../secret.txt` 都拒絕
    #[test]
    fn unsafe_paths_are_rejected_before_touching_disk() {
        let report = tempfile::tempdir().unwrap();
        let repo = tempfile::tempdir().unwrap();

        for bad_path in [
            "",
            "/etc/passwd",
            "../secret.txt",
            "a/../b.cs",
            "HEAD:a.cs",
            "a\\b.cs",
        ] {
            let outcome = SourceSnippet::load(report.path(), Some(repo.path()), bad_path, None);

            assert_eq!(outcome.unwrap_err().0, 400, "{bad_path}");
        }
    }

    /// repo 裡的捷徑 `notes.txt` 指到 repo 外的檔案，拒絕；指到 repo 裡的照樣看得到
    #[test]
    #[cfg(unix)]
    fn a_link_leading_out_of_the_repo_is_refused() {
        let report = tempfile::tempdir().unwrap();
        let repo = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        let secret = outside.path().join("secret.txt");

        std::fs::write(&secret, "secret\n").unwrap();
        std::fs::write(repo.path().join("README.md"), "shop\n").unwrap();
        std::os::unix::fs::symlink(&secret, repo.path().join("notes.txt")).unwrap();
        std::os::unix::fs::symlink("README.md", repo.path().join("about.txt")).unwrap();

        let leading_out = SourceSnippet::load(report.path(), Some(repo.path()), "notes.txt", None);
        let staying_in = SourceSnippet::load(report.path(), Some(repo.path()), "about.txt", None);

        assert_eq!(leading_out.unwrap_err().0, 403);
        assert_eq!(staying_in.unwrap().lines, ["shop"]);
    }
}

/// 功能：打開報告
/// 規則：預覽原始碼只顯示要看的那幾行，一次最多 800 行，二進位檔不顯示
#[cfg(test)]
mod snippet_lines_tests {
    use super::*;

    /// 5 行的檔案看第 2 到 4 行，並說總共 5 行
    #[test]
    fn requested_range_slices_one_based_lines_and_reports_total() {
        let report = tempfile::tempdir().unwrap();
        let repo = tempfile::tempdir().unwrap();
        let source_path = repo.path().join("src/App.ts");

        std::fs::create_dir_all(source_path.parent().unwrap()).unwrap();
        std::fs::write(&source_path, "one\ntwo\nthree\nfour\nfive\n").unwrap();

        let snippet =
            SourceSnippet::load(report.path(), Some(repo.path()), "src/App.ts", Some((2, 4)))
                .unwrap();

        assert_eq!(snippet.start_line, 2);
        assert_eq!(snippet.end_line, 4);
        assert_eq!(snippet.total_lines, 5);
        assert!(!snippet.truncated);
        assert_eq!(snippet.lines, ["two", "three", "four"]);
    }

    /// 900 行的檔案顯示前 800 行，並標出沒顯示完；二進位檔拒絕
    #[test]
    fn files_longer_than_the_limit_are_marked_truncated_and_binaries_are_refused() {
        let long_text = (1..=900)
            .map(|line| format!("line {line}"))
            .collect::<Vec<String>>()
            .join("\n");
        let snippet = slice_source_text("big.cs", &long_text, None).unwrap();
        let binary = slice_source_text("icon.png", "abc\0def", None);

        assert_eq!(
            (snippet.start_line, snippet.end_line, snippet.total_lines),
            (1, 800, 900)
        );
        assert!(snippet.truncated);
        assert_eq!(binary.unwrap_err().0, 415);
    }
}

/// 功能：打開報告
/// 規則：超過 1 MiB 的檔案不預覽
#[cfg(test)]
mod preview_size_tests {
    use super::*;

    /// 剛好 1 MiB 的檔案看得到，多 1 個位元組就拒絕
    #[test]
    fn a_file_one_byte_over_the_limit_is_refused() {
        let report = tempfile::tempdir().unwrap();
        let repo = tempfile::tempdir().unwrap();

        std::fs::write(repo.path().join("full.txt"), "a".repeat(1_048_576)).unwrap();
        std::fs::write(repo.path().join("over.txt"), "a".repeat(1_048_577)).unwrap();

        let full = SourceSnippet::load(report.path(), Some(repo.path()), "full.txt", None);
        let over = SourceSnippet::load(report.path(), Some(repo.path()), "over.txt", None);

        assert_eq!(full.unwrap().total_lines, 1);
        assert_eq!(over.unwrap_err().0, 413);
    }
}
