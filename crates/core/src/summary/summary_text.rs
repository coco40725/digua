use crate::compare::ChangeKind;
use crate::schema::EntrypointKind;
use crate::ui_language::UiLanguage;

/// `summary.md` 裡每一句話的英文與繁體中文寫法。
#[derive(Debug, Clone, Copy)]
pub struct SummaryText {
    language: UiLanguage,
}

impl SummaryText {
    pub const fn new(language: UiLanguage) -> Self {
        Self { language }
    }

    fn select(self, english: String, chinese: String) -> String {
        self.language.select(english, chinese)
    }

    pub fn format_title(self, base: &str, head: &str) -> String {
        self.select(
            format!("# digua impact report\n\nbase `{base}` → head `{head}`\n\n"),
            format!("# digua 影響報告\n\nbase `{base}` → head `{head}`\n\n"),
        )
    }

    pub fn format_coverage(
        self,
        analyzed_count: usize,
        project_count: usize,
        unresolved_count: usize,
    ) -> String {
        self.select(
            format!("Analyzed {analyzed_count}/{project_count} projects; {unresolved_count} calls could not be followed.\n"),
            format!("分析了 {analyzed_count}／{project_count} 個專案；追不下去的呼叫 {unresolved_count} 處。\n"),
        )
    }

    pub fn format_skipped_project(self, path: &str, reason: Option<&str>) -> String {
        let fallback = self.language.select("no reason given", "沒有原因");
        let first_line = reason
            .unwrap_or(fallback)
            .lines()
            .next()
            .unwrap_or_default();

        self.select(
            format!("- Skipped `{path}`: {first_line}"),
            format!("- 略過 `{path}`：{first_line}"),
        )
    }

    pub fn format_request_coverage(self, request_count: usize, unmatched_count: usize) -> String {
        self.select(
            format!("The front end sends {request_count} requests; {unmatched_count} match no back-end entry point.\n\n"),
            format!("前端送出的請求 {request_count} 個，{unmatched_count} 個對不上後端入口。\n\n"),
        )
    }

    pub fn format_unmatched_requests(self, unmatched_count: usize) -> String {
        self.select(
            format!("<details><summary>Requests that match no back-end entry point ({unmatched_count})</summary>\n"),
            format!("<details><summary>對不上後端入口的請求（{unmatched_count}）</summary>\n"),
        )
    }

    pub fn format_empty_overview(self) -> String {
        self.select(
            "## Overview\n\nNo method whose content changed was found.\n\n".to_owned(),
            "## 總覽\n\n沒有找到內容有改的 method。\n\n".to_owned(),
        )
    }

    pub fn format_overview(self, change_count: usize) -> String {
        self.select(
            format!("## Overview\n\n{change_count} methods changed.\n\n| Change | Kind | Affected entry points | Tables touched |\n|---|---|---|---|\n"),
            format!("## 總覽\n\n改動 {change_count} 個 method。\n\n| 改動 | 種類 | 受影響的入口 | 碰到的表 |\n|---|---|---|---|\n"),
        )
    }

    pub fn format_tables_heading(self, table_count: usize) -> String {
        self.select(
            format!("## Tables this change touches ({table_count})\n\n"),
            format!("## 這次會碰到的表（{table_count}）\n\n"),
        )
    }

    pub fn format_written_tables(self) -> &'static str {
        self.language.select("Written tables", "會寫入的表")
    }

    pub fn format_read_only_tables(self) -> &'static str {
        self.language.select("Read-only tables", "只讀取的表")
    }

    pub fn format_table_group(self, title: &str, table_count: usize) -> String {
        format!("**{}**\n\n", self.format_counted(title, table_count))
    }

    pub fn format_changes_heading(self) -> &'static str {
        self.language.select(
            "## Entry points each change affects\n\n",
            "## 每個改動影響的入口\n\n",
        )
    }

    pub fn format_change_heading(self, name: &str, change: ChangeKind) -> String {
        format!(
            "### `{name}`{}\n\n",
            self.wrap_parentheses(self.describe_change(change))
        )
    }

    pub fn format_touched_tables(self, tables: &str) -> String {
        self.select(
            format!("Tables touched: {tables}\n"),
            format!("碰到的表：{tables}\n"),
        )
    }

    pub fn format_entrypoint_group(self, kind: EntrypointKind, routes: &[String]) -> String {
        let label = self.format_counted(self.describe_kind(kind), routes.len());

        format!(
            "- {label}{}{}",
            self.format_colon(),
            self.format_list(routes)
        )
    }

    pub fn format_paths_summary(self, path_count: usize) -> String {
        self.select(
            format!("<details><summary>Paths from entry points to the change ({path_count})</summary>\n\n"),
            format!("<details><summary>從入口到改動的路徑（{path_count} 條）</summary>\n\n"),
        )
    }

    pub fn format_entrypoint_path(self, route: &str, steps: &str) -> String {
        format!("- `{route}`{}{steps}", self.format_colon())
    }

    pub fn format_framework_heading(self, constructor_count: usize) -> String {
        self.select(
            format!("## Constructors a framework creates ({constructor_count})\n\n"),
            format!("## 由框架建立的建構子（{constructor_count}）\n\n"),
        )
    }

    pub fn format_listed_change(self, name: &str, change: ChangeKind) -> String {
        format!(
            "- `{name}`{}",
            self.wrap_parentheses(self.describe_change(change))
        )
    }

    pub fn format_framework_note(self) -> &'static str {
        self.language.select(
            "\nNothing in the code calls these constructors directly. Usually a DI container or the GraphQL framework creates the objects, so the trace can't reach an entry point. Any entry point that uses these types may be affected.\n\n",
            "\n程式碼裡沒有直接呼叫這些建構子，通常是 DI 容器或 GraphQL 框架在建立物件，所以往上追不到入口。用到這些型別的入口都可能受影響。\n\n",
        )
    }

    pub fn format_unreached_heading(self, change_count: usize) -> String {
        self.select(
            format!("## Changes that reach no entry point ({change_count})\n\n"),
            format!("## 追不到入口的改動（{change_count}）\n\n"),
        )
    }

    pub fn format_unreached_note(self) -> &'static str {
        self.language.select(
            "\nReaching no entry point doesn't mean no effect: the code may be unused, called only by tests, or the trace may break somewhere along the way.\n",
            "\n追不到入口不代表沒有影響：可能是沒在用的程式、只有測試會呼叫，或中間有斷點。\n",
        )
    }

    pub fn format_entrypoint_count(self, kind: EntrypointKind, count: usize) -> String {
        format!("{} {count}", self.describe_kind(kind))
    }

    pub fn format_more_read_tables(self, read_count: usize) -> String {
        self.select(
            format!("{read_count} more read"),
            format!("另讀 {read_count} 張"),
        )
    }

    pub fn format_table(self, table: &str, operations: &[String], heuristic: bool) -> String {
        let guess_note = match (heuristic, self.language) {
            (false, _) => "",
            (true, UiLanguage::English) => "; SQL could not be parsed, guessed from keywords",
            (true, UiLanguage::Chinese) => "，SQL 解析失敗，依關鍵字推測",
        };
        let details = format!("{}{guess_note}", self.format_list(operations));

        format!("`{table}`{}", self.wrap_parentheses(&details))
    }

    pub fn format_list(self, parts: &[String]) -> String {
        parts.join(self.language.select(", ", "、"))
    }

    fn format_counted(self, label: &str, count: usize) -> String {
        format!("{label}{}", self.wrap_parentheses(&count.to_string()))
    }

    fn wrap_parentheses(self, text: &str) -> String {
        self.select(format!(" ({text})"), format!("（{text}）"))
    }

    fn format_colon(self) -> &'static str {
        self.language.select(": ", "：")
    }

    pub fn describe_change(self, change: ChangeKind) -> &'static str {
        match change {
            ChangeKind::Added => self.language.select("added", "新增"),
            ChangeKind::Removed => self.language.select("removed", "刪除"),
            ChangeKind::Body => self.language.select("modified", "內容修改"),
        }
    }

    fn describe_kind(self, kind: EntrypointKind) -> &'static str {
        match kind {
            EntrypointKind::Http => "HTTP",
            EntrypointKind::Graphql => "GraphQL",
            EntrypointKind::Grpc => "gRPC",
            EntrypointKind::Job => self.language.select("Background job", "背景工作"),
            EntrypointKind::Main => "Main",
            EntrypointKind::Page => self.language.select("Page", "頁面"),
        }
    }
}
