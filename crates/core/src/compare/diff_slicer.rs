use std::collections::{BTreeMap, BTreeSet};

use crate::compare::{ChangeKind, compare_snapshots};
use crate::schema::{Snapshot, SourceLocation, Symbol};

const OLD_PATH_PREFIX: &str = "--- ";
const NEW_PATH_PREFIX: &str = "+++ ";
const OLD_SIDE_PREFIX: &str = "a/";
const NEW_SIDE_PREFIX: &str = "b/";
const HUNK_PREFIX: &str = "@@ -";

#[derive(Clone, Copy, PartialEq, Eq)]
enum DiffSide {
    Old,
    New,
}

struct DiffHunk {
    old_start: u32,
    new_start: u32,
    lines: Vec<String>,
}

struct SlicedHunk {
    old_start: u32,
    new_start: u32,
    old_count: u32,
    new_count: u32,
    lines: Vec<String>,
}

struct HunkCursor {
    old_line: u32,
    new_line: u32,
}

#[must_use]
pub fn slice_symbol_diffs(
    base: &Snapshot,
    head: &Snapshot,
    repository_diff: &str,
) -> BTreeMap<String, String> {
    let hunks_by_path = parse_repository_diff(repository_diff);
    let base_symbols = map_symbols(base);
    let head_symbols = map_symbols(head);

    compare_snapshots(base, head)
        .into_iter()
        .filter_map(|change| {
            let (symbols_by_id, side) = if change.change == ChangeKind::Removed {
                (&base_symbols, DiffSide::Old)
            } else {
                (&head_symbols, DiffSide::New)
            };
            let location = &symbols_by_id.get(change.id.as_str())?.location;
            let hunks = hunks_by_path.get(&location.path)?;

            Some((change.id, slice_hunks(hunks, location, side)?))
        })
        .collect()
}

pub(super) fn list_changed_lines(repository_diff: &str) -> BTreeMap<String, BTreeSet<u32>> {
    parse_repository_diff(repository_diff)
        .into_iter()
        .map(|(path, hunks)| (path, hunks.iter().flat_map(list_hunk_lines).collect()))
        .collect()
}

fn list_hunk_lines(hunk: &DiffHunk) -> Vec<u32> {
    let mut cursor = HunkCursor {
        old_line: hunk.old_start,
        new_line: hunk.new_start,
    };
    let mut changed_lines: Vec<u32> = Vec::new();

    for line in &hunk.lines {
        if is_changed_line(line) {
            changed_lines.push(cursor.new_line);
        }

        advance_cursor(&mut cursor, line);
    }

    changed_lines
}

fn map_symbols(snapshot: &Snapshot) -> BTreeMap<&str, &Symbol> {
    snapshot
        .symbols
        .iter()
        .map(|symbol| (symbol.id.as_str(), symbol))
        .collect()
}

fn parse_repository_diff(repository_diff: &str) -> BTreeMap<String, Vec<DiffHunk>> {
    let mut hunks_by_path: BTreeMap<String, Vec<DiffHunk>> = BTreeMap::new();
    let mut file_paths: Vec<String> = Vec::new();
    let mut lines = repository_diff.lines();

    while let Some(line) = lines.next() {
        if let Some(path) = line.strip_prefix(OLD_PATH_PREFIX) {
            file_paths = path
                .strip_prefix(OLD_SIDE_PREFIX)
                .map(str::to_owned)
                .into_iter()
                .collect();
        } else if let Some(path) = line.strip_prefix(NEW_PATH_PREFIX) {
            file_paths.extend(path.strip_prefix(NEW_SIDE_PREFIX).map(str::to_owned));
        } else if let Some(hunk) = parse_hunk(line, &mut lines) {
            add_hunk(&mut hunks_by_path, &file_paths, &hunk);
        }
    }

    hunks_by_path
}

fn add_hunk(
    hunks_by_path: &mut BTreeMap<String, Vec<DiffHunk>>,
    file_paths: &[String],
    hunk: &DiffHunk,
) {
    let mut unique_paths: Vec<&String> = file_paths.iter().collect();

    unique_paths.dedup();

    for path in unique_paths {
        hunks_by_path
            .entry(path.clone())
            .or_default()
            .push(DiffHunk {
                old_start: hunk.old_start,
                new_start: hunk.new_start,
                lines: hunk.lines.clone(),
            });
    }
}

fn parse_hunk<'diff>(
    header: &str,
    lines: &mut impl Iterator<Item = &'diff str>,
) -> Option<DiffHunk> {
    let ranges = header.strip_prefix(HUNK_PREFIX)?;
    let (old_range, rest) = ranges.split_once(" +")?;
    let (new_range, _) = rest.split_once(" @@")?;
    let (old_start, mut old_remaining) = parse_range(old_range)?;
    let (new_start, mut new_remaining) = parse_range(new_range)?;
    let mut hunk_lines: Vec<String> = Vec::new();

    while old_remaining + new_remaining > 0 {
        let line = lines.next()?;

        match line.chars().next() {
            Some('-') => old_remaining = old_remaining.saturating_sub(1),
            Some('+') => new_remaining = new_remaining.saturating_sub(1),
            Some('\\') => {}
            _ => {
                old_remaining = old_remaining.saturating_sub(1);
                new_remaining = new_remaining.saturating_sub(1);
            }
        }

        hunk_lines.push(line.to_owned());
    }

    Some(DiffHunk {
        old_start,
        new_start,
        lines: hunk_lines,
    })
}

fn parse_range(range: &str) -> Option<(u32, u32)> {
    let (start, count) = range.split_once(',').unwrap_or((range, "1"));

    Some((start.parse().ok()?, count.parse().ok()?))
}

fn slice_hunks(hunks: &[DiffHunk], location: &SourceLocation, side: DiffSide) -> Option<String> {
    let rendered_hunks: Vec<String> = hunks
        .iter()
        .filter_map(|hunk| slice_hunk(hunk, location, side))
        .map(|sliced| render_hunk(&sliced))
        .collect();

    (!rendered_hunks.is_empty()).then(|| rendered_hunks.join("\n"))
}

fn slice_hunk(hunk: &DiffHunk, location: &SourceLocation, side: DiffSide) -> Option<SlicedHunk> {
    let mut cursor = HunkCursor {
        old_line: hunk.old_start,
        new_line: hunk.new_start,
    };
    let mut sliced: Option<SlicedHunk> = None;

    for line in &hunk.lines {
        let position = match side {
            DiffSide::Old => cursor.old_line,
            DiffSide::New => cursor.new_line,
        };

        if (location.start_line..=location.end_line).contains(&position) {
            add_sliced_line(&mut sliced, &cursor, line);
        }

        advance_cursor(&mut cursor, line);
    }

    sliced.filter(|kept| kept.lines.iter().any(|line| is_changed_line(line)))
}

fn add_sliced_line(sliced: &mut Option<SlicedHunk>, cursor: &HunkCursor, line: &str) {
    let kept = sliced.get_or_insert_with(|| SlicedHunk {
        old_start: cursor.old_line,
        new_start: cursor.new_line,
        old_count: 0,
        new_count: 0,
        lines: Vec::new(),
    });

    if !line.starts_with('+') && !line.starts_with('\\') {
        kept.old_count += 1;
    }

    if !line.starts_with('-') && !line.starts_with('\\') {
        kept.new_count += 1;
    }

    kept.lines.push(line.to_owned());
}

fn advance_cursor(cursor: &mut HunkCursor, line: &str) {
    match line.chars().next() {
        Some('-') => cursor.old_line += 1,
        Some('+') => cursor.new_line += 1,
        Some('\\') => {}
        _ => {
            cursor.old_line += 1;
            cursor.new_line += 1;
        }
    }
}

fn is_changed_line(line: &str) -> bool {
    line.starts_with('+') || line.starts_with('-')
}

fn render_hunk(sliced: &SlicedHunk) -> String {
    format!(
        "@@ -{},{} +{},{} @@\n{}",
        sliced.old_start,
        sliced.old_count,
        sliced.new_start,
        sliced.new_count,
        sliced.lines.join("\n")
    )
}
