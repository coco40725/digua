mod summary_text;

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;

use crate::schema::{EntrypointKind, ProjectStatus, SymbolKind};
use crate::trace::sql::SqlOperation;
use crate::trace::{ChangeTrace, EntrypointPath, TableImpact};
use crate::ui_language::UiLanguage;
use crate::view::{Coverage, ViewData};
use summary_text::SummaryText;

const ENTRYPOINT_KINDS: [EntrypointKind; 6] = [
    EntrypointKind::Page,
    EntrypointKind::Http,
    EntrypointKind::Graphql,
    EntrypointKind::Grpc,
    EntrypointKind::Job,
    EntrypointKind::Main,
];

#[must_use]
pub fn render_summary(view: &ViewData, language: UiLanguage) -> String {
    let text = SummaryText::new(language);
    let header = text.format_title(&view.base, &view.head);
    let (framework_constructors, unreached): (Vec<&ChangeTrace>, Vec<&ChangeTrace>) = view
        .changes
        .iter()
        .filter(|trace| trace.entrypoints.is_empty())
        .partition(|trace| trace.kind == Some(SymbolKind::Constructor));

    [
        header,
        render_coverage(&view.coverage, text),
        render_overview(&view.changes, text),
        render_report_tables(&view.tables, text),
        render_changes(&view.changes, text),
        render_framework_constructors(&framework_constructors, text),
        render_unreached(&unreached, text),
    ]
    .concat()
}

fn render_coverage(coverage_facts: &Coverage, text: SummaryText) -> String {
    let analyzed_count = coverage_facts
        .projects
        .iter()
        .filter(|project| project.status == ProjectStatus::Analyzed)
        .count();
    let mut coverage = text.format_coverage(
        analyzed_count,
        coverage_facts.projects.len(),
        coverage_facts.unresolved_count,
    );
    let skipped = coverage_facts
        .projects
        .iter()
        .filter(|project| project.status == ProjectStatus::Skipped);

    for project in skipped {
        let _ = writeln!(
            coverage,
            "{}",
            text.format_skipped_project(&project.path, project.reason.as_deref())
        );
    }

    coverage.push('\n');
    coverage.push_str(&render_request_coverage(coverage_facts, text));

    coverage
}

fn render_request_coverage(coverage_facts: &Coverage, text: SummaryText) -> String {
    if coverage_facts.request_target_count == 0 {
        return String::new();
    }

    let unmatched = &coverage_facts.unmatched_request_targets;
    let mut coverage =
        text.format_request_coverage(coverage_facts.request_target_count, unmatched.len());

    if unmatched.is_empty() {
        return coverage;
    }

    let _ = writeln!(
        coverage,
        "{}",
        text.format_unmatched_requests(unmatched.len())
    );

    for target in unmatched {
        let _ = writeln!(coverage, "- `{target}`");
    }

    coverage.push_str("\n</details>\n\n");

    coverage
}

fn render_overview(changes: &[ChangeTrace], text: SummaryText) -> String {
    if changes.is_empty() {
        return text.format_empty_overview();
    }

    let mut overview = text.format_overview(changes.len());

    for change in changes {
        let tables = describe_tables_briefly(&change.tables, text);

        let _ = writeln!(
            overview,
            "| `{}` | {} | {} | {tables} |",
            describe_name(&change.name),
            text.describe_change(change.change),
            count_entrypoints(&change.entrypoints, text)
        );
    }

    overview.push('\n');

    overview
}

fn render_report_tables(tables: &[TableImpact], text: SummaryText) -> String {
    if tables.is_empty() {
        return String::new();
    }

    let (written, read_only): (Vec<&TableImpact>, Vec<&TableImpact>) =
        tables.iter().partition(|table| is_written(table));
    let written_group = render_table_group(text.format_written_tables(), &written, text);
    let read_only_group = render_table_group(text.format_read_only_tables(), &read_only, text);
    let mut section = text.format_tables_heading(tables.len());

    section.push_str(&written_group);
    section.push_str(&read_only_group);

    section
}

fn render_table_group(title: &str, tables: &[&TableImpact], text: SummaryText) -> String {
    if tables.is_empty() {
        return String::new();
    }

    let mut group = text.format_table_group(title, tables.len());

    for table in tables {
        let _ = writeln!(group, "- {}", describe_table(table, text));
    }

    group.push('\n');

    group
}

fn render_changes(changes: &[ChangeTrace], text: SummaryText) -> String {
    let reached: Vec<&ChangeTrace> = changes
        .iter()
        .filter(|change| !change.entrypoints.is_empty())
        .collect();

    if reached.is_empty() {
        return String::new();
    }

    let blocks: Vec<String> = reached
        .into_iter()
        .map(|change| render_change(change, text))
        .collect();

    format!("{}{}", text.format_changes_heading(), blocks.concat())
}

fn render_change(change: &ChangeTrace, text: SummaryText) -> String {
    let mut block = text.format_change_heading(&describe_name(&change.name), change.change);

    if !change.tables.is_empty() {
        let tables = describe_tables(&change.tables, text);

        let _ = writeln!(block, "{}", text.format_touched_tables(&tables));
    }

    block.push_str(&render_entrypoint_groups(&change.entrypoints, text));
    block.push_str(&render_paths(&change.entrypoints, text));

    block
}

fn render_entrypoint_groups(entrypoints: &[EntrypointPath], text: SummaryText) -> String {
    let distinct_entrypoints = list_distinct_entrypoints(entrypoints);
    let mut groups = String::new();

    for kind in ENTRYPOINT_KINDS {
        let routes: Vec<String> = distinct_entrypoints
            .iter()
            .filter(|entrypoint| entrypoint.kind == kind)
            .map(|entrypoint| format!("`{}`", entrypoint.route))
            .collect();

        if !routes.is_empty() {
            let _ = writeln!(groups, "{}", text.format_entrypoint_group(kind, &routes));
        }
    }

    groups.push('\n');

    groups
}

fn render_paths(entrypoints: &[EntrypointPath], text: SummaryText) -> String {
    let mut paths = text.format_paths_summary(entrypoints.len());

    for entrypoint in entrypoints {
        let steps: Vec<String> = entrypoint
            .names
            .iter()
            .map(|name| describe_name(name))
            .collect();

        let path = text.format_entrypoint_path(&entrypoint.route, &steps.join(" → "));

        let _ = writeln!(paths, "{path}");
    }

    paths.push_str("\n</details>\n\n");

    paths
}

fn render_framework_constructors(constructors: &[&ChangeTrace], text: SummaryText) -> String {
    if constructors.is_empty() {
        return String::new();
    }

    let mut section = text.format_framework_heading(constructors.len());

    for constructor in constructors {
        let line = text.format_listed_change(&describe_name(&constructor.name), constructor.change);

        let _ = writeln!(section, "{line}");
    }

    section.push_str(text.format_framework_note());

    section
}

fn render_unreached(unreached: &[&ChangeTrace], text: SummaryText) -> String {
    if unreached.is_empty() {
        return String::new();
    }

    let mut section = text.format_unreached_heading(unreached.len());

    for trace in unreached {
        let _ = writeln!(section, "- `{}`", describe_name(&trace.name));
    }

    section.push_str(text.format_unreached_note());

    section
}

fn count_entrypoints(entrypoints: &[EntrypointPath], text: SummaryText) -> String {
    if entrypoints.is_empty() {
        return "—".to_owned();
    }

    let mut counts: BTreeMap<usize, usize> = BTreeMap::new();

    for entrypoint in list_distinct_entrypoints(entrypoints) {
        let order = ENTRYPOINT_KINDS
            .iter()
            .position(|kind| *kind == entrypoint.kind)
            .unwrap_or_default();

        *counts.entry(order).or_default() += 1;
    }

    let parts: Vec<String> = counts
        .into_iter()
        .map(|(order, count)| text.format_entrypoint_count(ENTRYPOINT_KINDS[order], count))
        .collect();

    text.format_list(&parts)
}

fn list_distinct_entrypoints(entrypoints: &[EntrypointPath]) -> Vec<&EntrypointPath> {
    let mut seen_ids: BTreeSet<&str> = BTreeSet::new();

    entrypoints
        .iter()
        .filter(|entrypoint| seen_ids.insert(entrypoint.id.as_str()))
        .collect()
}

fn describe_tables_briefly(tables: &[TableImpact], text: SummaryText) -> String {
    if tables.is_empty() {
        return "—".to_owned();
    }

    let written: Vec<String> = tables
        .iter()
        .filter(|table| is_written(table))
        .map(|table| describe_table(table, text))
        .collect();
    let read_count = tables.len() - written.len();
    let mut parts = written;

    if read_count > 0 {
        parts.push(text.format_more_read_tables(read_count));
    }

    text.format_list(&parts)
}

fn is_written(table: &TableImpact) -> bool {
    table
        .operations
        .iter()
        .any(|operation| *operation != SqlOperation::Select)
}

fn describe_tables(tables: &[TableImpact], text: SummaryText) -> String {
    let descriptions: Vec<String> = tables
        .iter()
        .map(|table| describe_table(table, text))
        .collect();

    text.format_list(&descriptions)
}

fn describe_table(table: &TableImpact, text: SummaryText) -> String {
    let operations: Vec<String> = table
        .operations
        .iter()
        .map(|operation| format!("{operation:?}").to_uppercase())
        .collect();

    text.format_table(&table.table, &operations, table.heuristic)
}

fn describe_name(name: &str) -> String {
    if !name.starts_with("cs:") {
        return name.to_owned();
    }

    let without_prefix = name.splitn(3, ':').nth(2).unwrap_or(name);
    let without_kind = without_prefix
        .split_once(':')
        .map_or(without_prefix, |(_, rest)| rest);
    let without_parameters = without_kind.split('(').next().unwrap_or(without_kind);

    match name.split_once("#resolver") {
        Some((_, field)) => format!("{without_parameters}#resolver{field}"),
        None => without_parameters.to_owned(),
    }
}
