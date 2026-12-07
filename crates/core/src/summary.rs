use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;

use crate::compare::ChangeKind;
use crate::impact::{ChangeTrace, EntrypointPath, ImpactReport, TableImpact};
use crate::schema::{EntrypointKind, ProjectStatus, SymbolKind};
use crate::sql::SqlOperation;

const ENTRYPOINT_KINDS: [EntrypointKind; 6] = [
    EntrypointKind::Page,
    EntrypointKind::Http,
    EntrypointKind::Graphql,
    EntrypointKind::Grpc,
    EntrypointKind::Job,
    EntrypointKind::Main,
];

#[must_use]
pub fn render_summary(report: &ImpactReport) -> String {
    let header = format!(
        "# digua 影響報告\n\nbase `{}` → head `{}`\n\n",
        report.base, report.head
    );
    let (framework_constructors, unreached): (Vec<&ChangeTrace>, Vec<&ChangeTrace>) = report
        .changes
        .iter()
        .filter(|trace| trace.entrypoints.is_empty())
        .partition(|trace| trace.kind == Some(SymbolKind::Constructor));

    [
        header,
        render_coverage(report),
        render_overview(&report.changes),
        render_report_tables(&report.tables),
        render_changes(&report.changes),
        render_framework_constructors(&framework_constructors),
        render_unreached(&unreached),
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
    coverage.push_str(&render_request_coverage(report));

    coverage
}

fn render_request_coverage(report: &ImpactReport) -> String {
    if report.request_target_count == 0 {
        return String::new();
    }

    let unmatched = &report.unmatched_request_targets;
    let mut coverage = format!(
        "前端送出的請求 {} 個，{} 個對不上後端入口。\n\n",
        report.request_target_count,
        unmatched.len()
    );

    if unmatched.is_empty() {
        return coverage;
    }

    let _ = writeln!(
        coverage,
        "<details><summary>對不上後端入口的請求（{}）</summary>\n",
        unmatched.len()
    );

    for target in unmatched {
        let _ = writeln!(coverage, "- `{target}`");
    }

    coverage.push_str("\n</details>\n\n");

    coverage
}

fn render_overview(changes: &[ChangeTrace]) -> String {
    if changes.is_empty() {
        return "## 總覽\n\n沒有找到內容有改的 method。\n\n".to_owned();
    }

    let mut overview = format!(
        "## 總覽\n\n改動 {} 個 method。\n\n| 改動 | 種類 | 受影響的入口 | 碰到的表 |\n|---|---|---|---|\n",
        changes.len()
    );

    for change in changes {
        let tables = describe_tables_briefly(&change.tables);

        let _ = writeln!(
            overview,
            "| `{}` | {} | {} | {tables} |",
            describe_name(&change.name),
            describe_change(change.change),
            count_entrypoints(&change.entrypoints)
        );
    }

    overview.push('\n');

    overview
}

fn render_report_tables(tables: &[TableImpact]) -> String {
    if tables.is_empty() {
        return String::new();
    }

    let (written, read_only): (Vec<&TableImpact>, Vec<&TableImpact>) =
        tables.iter().partition(|table| is_written(table));
    let mut section = format!("## 這次會碰到的表（{}）\n\n", tables.len());

    section.push_str(&render_table_group("會寫入的表", &written));
    section.push_str(&render_table_group("只讀取的表", &read_only));

    section
}

fn render_table_group(title: &str, tables: &[&TableImpact]) -> String {
    if tables.is_empty() {
        return String::new();
    }

    let mut group = format!("**{title}（{}）**\n\n", tables.len());

    for table in tables {
        let _ = writeln!(group, "- {}", describe_table(table));
    }

    group.push('\n');

    group
}

fn render_changes(changes: &[ChangeTrace]) -> String {
    let reached: Vec<&ChangeTrace> = changes
        .iter()
        .filter(|change| !change.entrypoints.is_empty())
        .collect();

    if reached.is_empty() {
        return String::new();
    }

    let blocks: Vec<String> = reached.into_iter().map(render_change).collect();

    format!("## 每個改動影響的入口\n\n{}", blocks.concat())
}

fn render_change(change: &ChangeTrace) -> String {
    let mut block = format!(
        "### `{}`（{}）\n\n",
        describe_name(&change.name),
        describe_change(change.change)
    );

    if !change.tables.is_empty() {
        let _ = writeln!(block, "碰到的表：{}\n", describe_tables(&change.tables));
    }

    block.push_str(&render_entrypoint_groups(&change.entrypoints));
    block.push_str(&render_paths(&change.entrypoints));

    block
}

fn render_entrypoint_groups(entrypoints: &[EntrypointPath]) -> String {
    let distinct_entrypoints = list_distinct_entrypoints(entrypoints);
    let mut groups = String::new();

    for kind in ENTRYPOINT_KINDS {
        let routes: Vec<String> = distinct_entrypoints
            .iter()
            .filter(|entrypoint| entrypoint.kind == kind)
            .map(|entrypoint| format!("`{}`", entrypoint.route))
            .collect();

        if !routes.is_empty() {
            let _ = writeln!(
                groups,
                "- {}（{}）：{}",
                describe_kind(kind),
                routes.len(),
                routes.join("、")
            );
        }
    }

    groups.push('\n');

    groups
}

fn render_paths(entrypoints: &[EntrypointPath]) -> String {
    let mut paths = format!(
        "<details><summary>從入口到改動的路徑（{} 條）</summary>\n\n",
        entrypoints.len()
    );

    for entrypoint in entrypoints {
        let steps: Vec<String> = entrypoint
            .names
            .iter()
            .map(|name| describe_name(name))
            .collect();

        let _ = writeln!(paths, "- `{}`：{}", entrypoint.route, steps.join(" → "));
    }

    paths.push_str("\n</details>\n\n");

    paths
}

fn render_framework_constructors(constructors: &[&ChangeTrace]) -> String {
    if constructors.is_empty() {
        return String::new();
    }

    let mut section = format!("## 由框架建立的建構子（{}）\n\n", constructors.len());

    for constructor in constructors {
        let _ = writeln!(
            section,
            "- `{}`（{}）",
            describe_name(&constructor.name),
            describe_change(constructor.change)
        );
    }

    section.push_str("\n程式碼裡沒有直接呼叫這些建構子，通常是 DI 容器或 GraphQL 框架在建立物件，所以往上追不到入口。用到這些型別的入口都可能受影響。\n\n");

    section
}

fn render_unreached(unreached: &[&ChangeTrace]) -> String {
    if unreached.is_empty() {
        return String::new();
    }

    let mut section = format!("## 追不到入口的改動（{}）\n\n", unreached.len());

    for trace in unreached {
        let _ = writeln!(section, "- `{}`", describe_name(&trace.name));
    }

    section.push_str(
        "\n追不到入口不代表沒有影響：可能是沒在用的程式、只有測試會呼叫，或中間有斷點。\n",
    );

    section
}

fn count_entrypoints(entrypoints: &[EntrypointPath]) -> String {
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
        .map(|(order, count)| format!("{} {count}", describe_kind(ENTRYPOINT_KINDS[order])))
        .collect();

    parts.join("、")
}

fn list_distinct_entrypoints(entrypoints: &[EntrypointPath]) -> Vec<&EntrypointPath> {
    let mut seen_ids: BTreeSet<&str> = BTreeSet::new();

    entrypoints
        .iter()
        .filter(|entrypoint| seen_ids.insert(entrypoint.id.as_str()))
        .collect()
}

fn describe_tables_briefly(tables: &[TableImpact]) -> String {
    if tables.is_empty() {
        return "—".to_owned();
    }

    let written: Vec<String> = tables
        .iter()
        .filter(|table| is_written(table))
        .map(describe_table)
        .collect();
    let read_count = tables.len() - written.len();
    let mut parts = written;

    if read_count > 0 {
        parts.push(format!("另讀 {read_count} 張"));
    }

    parts.join("、")
}

fn is_written(table: &TableImpact) -> bool {
    table
        .operations
        .iter()
        .any(|operation| *operation != SqlOperation::Select)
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

fn describe_change(change: ChangeKind) -> &'static str {
    match change {
        ChangeKind::Added => "新增",
        ChangeKind::Removed => "刪除",
        ChangeKind::Body => "內容修改",
    }
}

fn describe_kind(kind: EntrypointKind) -> &'static str {
    match kind {
        EntrypointKind::Http => "HTTP",
        EntrypointKind::Graphql => "GraphQL",
        EntrypointKind::Grpc => "gRPC",
        EntrypointKind::Job => "背景工作",
        EntrypointKind::Main => "Main",
        EntrypointKind::Page => "頁面",
    }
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
