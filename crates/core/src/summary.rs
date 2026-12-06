use std::fmt::Write as _;

use crate::impact::{ChangeTrace, ImpactReport, TableImpact};
use crate::schema::ProjectStatus;

#[must_use]
pub fn render_summary(report: &ImpactReport) -> String {
    let header = format!(
        "# digua 影響報告\n\nbase `{}` → head `{}`\n\n",
        report.base, report.head
    );

    [
        header,
        render_coverage(report),
        render_report_tables(&report.tables),
        render_changes(&report.changes),
        render_unreached(&report.unreached),
    ]
    .concat()
}

fn render_coverage(report: &ImpactReport) -> String {
    let analyzed_count = report
        .projects
        .iter()
        .filter(|project| project.status == ProjectStatus::Analyzed)
        .count();
    let mut coverage = format!(
        "分析了 {analyzed_count}／{} 個專案；追不下去的呼叫 {} 處。\n",
        report.projects.len(),
        report.unresolved_count
    );
    let skipped = report
        .projects
        .iter()
        .filter(|project| project.status == ProjectStatus::Skipped);

    for project in skipped {
        let reason = project.reason.as_deref().unwrap_or("沒有原因");
        let first_line = reason.lines().next().unwrap_or_default();

        let _ = writeln!(coverage, "- 略過 `{}`：{first_line}", project.path);
    }

    coverage.push('\n');

    coverage
}

fn render_changes(changes: &[ChangeTrace]) -> String {
    let mut section = format!("## 改動的 method（{}）\n\n", changes.len());

    for change in changes {
        section.push_str(&render_change(change));
    }

    section
}

fn render_change(change: &ChangeTrace) -> String {
    let mut block = format!(
        "### `{}`（{:?}）\n\n",
        describe_symbol(&change.id),
        change.change
    );

    if !change.tables.is_empty() {
        let _ = writeln!(block, "碰到的表：{}\n", describe_tables(&change.tables));
    }

    if change.entrypoints.is_empty() {
        block.push_str("沒有追到入口。\n\n");

        return block;
    }

    for entrypoint in &change.entrypoints {
        let steps: Vec<String> = entrypoint
            .path
            .iter()
            .map(|id| describe_symbol(id))
            .collect();

        let _ = writeln!(block, "- `{}`：{}", entrypoint.route, steps.join(" → "));
    }

    block.push('\n');

    block
}

fn render_unreached(unreached: &[String]) -> String {
    if unreached.is_empty() {
        return String::new();
    }

    let mut section = format!("## 追不到入口的改動（{}）\n\n", unreached.len());

    for id in unreached {
        let _ = writeln!(section, "- `{}`", describe_symbol(id));
    }

    section.push_str(
        "\n追不到入口不代表沒有影響：可能是沒在用的程式、只有測試會呼叫，或中間有斷點。\n",
    );

    section
}

fn describe_symbol(id: &str) -> String {
    let without_prefix = id.splitn(3, ':').nth(2).unwrap_or(id);
    let without_kind = without_prefix
        .split_once(':')
        .map_or(without_prefix, |(_, rest)| rest);
    let without_parameters = without_kind.split('(').next().unwrap_or(without_kind);
    let resolver = id.split_once("#resolver").map(|(_, field)| field);

    match resolver {
        Some(field) => format!("{without_parameters}#resolver{field}"),
        None => without_parameters.to_owned(),
    }
}

fn render_report_tables(tables: &[TableImpact]) -> String {
    if tables.is_empty() {
        return String::new();
    }

    let mut section = format!("## 這次會碰到的表（{}）\n\n", tables.len());

    for table in tables {
        let _ = writeln!(section, "- {}", describe_table(table));
    }

    section.push('\n');

    section
}

fn describe_tables(tables: &[TableImpact]) -> String {
    let descriptions: Vec<String> = tables.iter().map(describe_table).collect();

    descriptions.join("、")
}

fn describe_table(table: &TableImpact) -> String {
    let operations: Vec<String> = table
        .operations
        .iter()
        .map(|operation| format!("{operation:?}").to_uppercase())
        .collect();
    let guess_note = if table.heuristic {
        "，SQL 解析失敗，依關鍵字推測"
    } else {
        ""
    };

    format!("`{}`（{}{guess_note}）", table.table, operations.join("、"))
}
