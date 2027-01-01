//! 功能：讀出資料表結構
//! 規則：每張表標出它在哪種資料庫，判斷不了就不標

use digua_core::schema::{DbAccess, SchemaTable, SchemaTableSource};
use digua_core::view::{ReportExtensions, ReportInputs, compose_report_extensions};

use crate::fixtures::extensions::{REPOSITORY_SAVE, build_inputs, build_shop_snapshot};
use crate::support::build_db_access;

/// 專案用 MySQL，但這句 SQL 走 SQL Server 連線，查到的表標成 SQL Server
#[test]
fn table_sent_hand_written_sql_takes_the_database_of_its_connection() {
    let extensions = compose_database_report(&["mysql"], Some("sql-server"));

    assert_eq!(
        extensions
            .table_databases
            .get("dbo.legacy_customers")
            .map(String::as_str),
        Some("sql-server")
    );
}

/// 只有一種資料庫時，EF Core 的表標成 MySQL；連線看不出種類的手寫 SQL，查到的表不標
#[test]
fn mapped_table_takes_the_only_ef_core_provider() {
    let extensions = compose_database_report(&["mysql"], None);

    assert_eq!(
        extensions
            .table_databases
            .get("shop.items")
            .map(String::as_str),
        Some("mysql")
    );
    assert_eq!(extensions.table_databases.get("dbo.legacy_customers"), None);
}

/// 同時用 MySQL 和 PostgreSQL 時，EF Core 的表不標
#[test]
fn mapped_table_is_left_out_when_two_providers_could_hold_it() {
    let extensions = compose_database_report(&["mysql", "postgresql"], None);

    assert_eq!(extensions.table_databases.get("shop.items"), None);
}

fn build_schema_table(name: &str) -> SchemaTable {
    SchemaTable {
        name: name.to_owned(),
        source: SchemaTableSource::EfCore,
        source_path: "api/Data/ShopDbContext.cs".to_owned(),
        columns: Vec::new(),
        indexes: Vec::new(),
        foreign_keys: Vec::new(),
    }
}

fn compose_database_report(
    database_kinds: &[&str],
    sql_database: Option<&str>,
) -> ReportExtensions {
    let mut snapshot = build_shop_snapshot();

    snapshot.database_kinds = database_kinds
        .iter()
        .map(|kind| (*kind).to_owned())
        .collect();
    snapshot.db_access.push(DbAccess {
        database: sql_database.map(str::to_owned),
        held_by: Vec::new(),
        ..build_db_access(REPOSITORY_SAVE, "SELECT name FROM dbo.legacy_customers")
    });

    let inputs = ReportInputs {
        schema_tables: vec![
            build_schema_table("shop.orders"),
            build_schema_table("shop.items"),
        ],
        ..build_inputs()
    };

    compose_report_extensions(&snapshot, &snapshot, inputs)
}
