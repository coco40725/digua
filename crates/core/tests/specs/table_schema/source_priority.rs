//! 功能：讀出資料表結構
//! 規則：同一張表有好幾個來源時，先用資料庫匯出檔，再用 migration，最後才用 EF Core

use digua_core::schema::{SchemaColumn, SchemaTable, SchemaTableSource};
use digua_core::trace::sql::merge_schema_sources;

use crate::fixtures::schema_sources::{build_script, list_sources};

/// 三邊都有客戶表時用匯出檔，表名大小寫不同也算同一張；訂單表用 migration，只有 EF Core 有的付款表用 EF Core
#[test]
fn dump_wins_over_migration_and_migration_wins_over_ef_core() {
    let dump = build_script(
        "ci/schema.sql",
        "CREATE TABLE shop.customers (id INT NOT NULL);",
    );
    let migrations = vec![build_script(
        "db/migrations/V1__init.sql",
        "CREATE TABLE SHOP.CUSTOMERS (id INT NOT NULL);\nCREATE TABLE shop.orders (id INT NOT NULL);",
    )];
    let ef_core_tables = vec![
        build_ef_core_table("shop.customers"),
        build_ef_core_table("shop.orders"),
        build_ef_core_table("shop.payments"),
    ];
    let merged = merge_schema_sources(Some(&dump), &migrations, &ef_core_tables);

    assert_eq!(
        list_sources(&merged.tables),
        [
            ("shop.customers", SchemaTableSource::Dump, "ci/schema.sql"),
            (
                "shop.orders",
                SchemaTableSource::Migration,
                "db/migrations/V1__init.sql"
            ),
            (
                "shop.payments",
                SchemaTableSource::EfCore,
                "Shop/ShopDbContext.cs"
            ),
        ]
    );
}

fn build_ef_core_table(name: &str) -> SchemaTable {
    SchemaTable {
        name: name.to_owned(),
        source: SchemaTableSource::EfCore,
        source_path: "Shop/ShopDbContext.cs".to_owned(),
        columns: vec![SchemaColumn {
            name: "id".to_owned(),
            type_name: "int".to_owned(),
            nullable: false,
            primary_key: true,
        }],
        indexes: Vec::new(),
        foreign_keys: Vec::new(),
    }
}
