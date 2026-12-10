mod support;

use digua_core::graph::TableAliases;
use digua_core::query::{build_view_graph_index, list_table_users};
use digua_core::schema::{SchemaTableSource, Snapshot};
use digua_core::trace::sql::SqlOperation;
use digua_core::trace::trace_impact;
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};
use support::{build_db_access, build_snapshot, build_symbol};

const READER: &str = "cs:Ads:M:Ads.CreativeReader.FindAsync";
const WRITER: &str = "cs:Ads:M:Ads.CreativeWriter.DeleteAsync";

fn build_creative_snapshot(body_hash: &str, statements: [&str; 2]) -> Snapshot {
    let mut snapshot = build_snapshot(
        vec![
            build_symbol(READER, body_hash),
            build_symbol(WRITER, body_hash),
        ],
        Vec::new(),
    );

    snapshot.db_access = vec![
        build_db_access(READER, statements[0]),
        build_db_access(WRITER, statements[1]),
    ];

    snapshot
}

fn build_mixed_spelling_view(statements: [&str; 2]) -> ViewData {
    let base = build_creative_snapshot("old", statements);
    let head = build_creative_snapshot("new", statements);
    let report = trace_impact(&base, &head);
    let extensions = compose_report_extensions(&base, &head, ReportInputs::default());

    build_view_data(&report, (&base, &head), extensions)
}

fn list_table_node_ids(view: &ViewData) -> Vec<&str> {
    view.nodes
        .iter()
        .map(|node| node.id.as_str())
        .filter(|id| id.starts_with("table:"))
        .collect()
}

const MIXED_SPELLINGS: [&str; 2] = [
    "SELECT id, name FROM creative WHERE id = @Id",
    "UPDATE adexchange.creative SET deleted = 1 WHERE id = @Id",
];

#[test]
fn an_unqualified_name_with_one_qualified_spelling_becomes_that_spelling() {
    let aliases = TableAliases::new(["creative", "adexchange.creative", "adexchange.campaign"]);

    assert_eq!(aliases.resolve("creative"), "adexchange.creative");
    assert_eq!(aliases.resolve("CREATIVE"), "adexchange.creative");
    assert_eq!(aliases.resolve("campaign"), "campaign");
}

#[test]
fn an_unqualified_name_with_two_schemas_stays_its_own_table() {
    let aliases = TableAliases::new(["orders", "billing.orders", "shop.orders"]);

    assert_eq!(aliases.resolve("orders"), "orders");
    assert_eq!(aliases.resolve("shop.orders"), "shop.orders");
    assert_eq!(aliases.resolve("billing.orders"), "billing.orders");
}

#[test]
fn names_that_differ_only_in_case_take_the_most_used_spelling() {
    let aliases = TableAliases::new(["Creative", "creative", "creative"]);

    assert_eq!(aliases.resolve("Creative"), "creative");
}

#[test]
fn both_spellings_become_one_schema_entry_with_the_columns_of_both() {
    let snapshot = build_creative_snapshot("same", MIXED_SPELLINGS);
    let extensions = compose_report_extensions(&snapshot, &snapshot, ReportInputs::default());
    let schema: Vec<(&str, SchemaTableSource, Vec<&str>)> = extensions
        .schema
        .iter()
        .map(|table| {
            let columns = table
                .columns
                .iter()
                .map(|column| column.name.as_str())
                .collect();

            (table.name.as_str(), table.source, columns)
        })
        .collect();
    let accessed_tables: Vec<&str> = extensions
        .column_access
        .iter()
        .map(|access| access.table.as_str())
        .collect();

    assert_eq!(
        schema,
        [(
            "adexchange.creative",
            SchemaTableSource::SqlOnly,
            vec!["deleted", "id", "name"]
        )]
    );
    assert_eq!(
        accessed_tables,
        ["adexchange.creative", "adexchange.creative"]
    );
}

#[test]
fn both_spellings_are_one_table_node_and_one_impacted_table() {
    let view = build_mixed_spelling_view(MIXED_SPELLINGS);
    let impacted: Vec<(&str, &[SqlOperation])> = view
        .tables
        .iter()
        .map(|table| (table.table.as_str(), table.operations.as_slice()))
        .collect();

    assert_eq!(list_table_node_ids(&view), ["table:adexchange.creative"]);
    assert_eq!(
        impacted,
        [(
            "adexchange.creative",
            [SqlOperation::Select, SqlOperation::Update].as_slice()
        )]
    );
}

#[test]
fn two_different_schemas_keep_two_table_nodes() {
    let view = build_mixed_spelling_view([
        "SELECT id FROM billing.creative",
        "UPDATE adexchange.creative SET deleted = 1",
    ]);

    assert_eq!(
        list_table_node_ids(&view),
        ["table:adexchange.creative", "table:billing.creative"]
    );
}

#[test]
fn asking_for_the_qualified_name_finds_the_users_of_both_spellings() {
    let view = build_mixed_spelling_view(MIXED_SPELLINGS);
    let graph = build_view_graph_index(&view);
    let user_ids: Vec<String> = list_table_users(&graph, "adexchange.creative")
        .into_iter()
        .map(|user| user.symbol.id)
        .collect();

    assert_eq!(user_ids, [READER, WRITER]);
}
