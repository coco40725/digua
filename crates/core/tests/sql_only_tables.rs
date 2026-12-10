mod support;

use digua_core::schema::{SchemaColumn, SchemaTable, SchemaTableSource, Snapshot};
use digua_core::view::{ReportInputs, compose_report_extensions};
use support::{build_db_access, build_snapshot, build_symbol};

const REPOSITORY: &str = "cs:Shop:M:Shop.OrderRepository.SaveAsync";

fn build_sql_snapshot(statements: &[&str]) -> Snapshot {
    let mut snapshot = build_snapshot(vec![build_symbol(REPOSITORY, "same")], Vec::new());

    snapshot.db_access = statements
        .iter()
        .map(|sql| build_db_access(REPOSITORY, sql))
        .collect();

    snapshot
}

fn build_migration_table(name: &str) -> SchemaTable {
    SchemaTable {
        name: name.to_owned(),
        source: SchemaTableSource::Migration,
        source_path: "db/migrations/V1__init.sql".to_owned(),
        columns: Vec::new(),
        indexes: Vec::new(),
        foreign_keys: Vec::new(),
    }
}

fn list_schema(
    statements: &[&str],
    schema_tables: Vec<SchemaTable>,
) -> Vec<(String, SchemaTableSource)> {
    let snapshot = build_sql_snapshot(statements);
    let inputs = ReportInputs {
        schema_tables,
        ..ReportInputs::default()
    };
    let extensions = compose_report_extensions(&snapshot, &snapshot, inputs);

    extensions
        .schema
        .into_iter()
        .map(|table| (table.name, table.source))
        .collect()
}

#[test]
fn a_table_seen_only_in_sql_is_listed_with_the_columns_its_sql_touches() {
    let snapshot = build_sql_snapshot(&[
        "SELECT mallid, Name FROM adexchange.layoutstyle WHERE id = @Id",
        "UPDATE adexchange.layoutstyle SET name = @Name, deleted = 1 WHERE id = @Id",
        "SELECT * FROM adexchange.layoutstyle",
    ]);
    let extensions = compose_report_extensions(&snapshot, &snapshot, ReportInputs::default());
    let column_names = ["deleted", "id", "mallid", "Name"];

    assert_eq!(
        extensions.schema,
        [SchemaTable {
            name: "adexchange.layoutstyle".to_owned(),
            source: SchemaTableSource::SqlOnly,
            source_path: String::new(),
            columns: column_names
                .iter()
                .map(|name| SchemaColumn {
                    name: (*name).to_owned(),
                    type_name: String::new(),
                    nullable: false,
                    primary_key: false,
                })
                .collect(),
            indexes: Vec::new(),
            foreign_keys: Vec::new(),
        }]
    );
}

#[test]
fn a_qualified_sql_table_with_an_unqualified_schema_table_is_not_listed_twice() {
    let schema = list_schema(
        &["SELECT id FROM shop.orders JOIN shop.items ON items.order_id = orders.id"],
        vec![build_migration_table("orders")],
    );

    assert_eq!(
        schema,
        [
            ("orders".to_owned(), SchemaTableSource::Migration),
            ("shop.items".to_owned(), SchemaTableSource::SqlOnly),
        ]
    );
}

#[test]
fn the_same_table_name_in_another_schema_is_a_different_table() {
    let schema = list_schema(
        &["SELECT id FROM shop.orders"],
        vec![build_migration_table("billing.orders")],
    );

    assert_eq!(
        schema,
        [
            ("billing.orders".to_owned(), SchemaTableSource::Migration),
            ("shop.orders".to_owned(), SchemaTableSource::SqlOnly),
        ]
    );
}
