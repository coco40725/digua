//! 功能：讀出資料表結構
//! 規則：migration 依版本號的數字順序套用，後面的修改疊在前面的結果上

use digua_core::schema::{SchemaForeignKey, SchemaIndex};
use digua_core::trace::sql::{merge_schema_sources, sort_migrations};

use crate::fixtures::schema_sources::build_script;

/// 順序是 `V1_1`、`V2`、`V10`，不會把 `V10` 排在 `V2` 前面
#[test]
fn migrations_are_sorted_by_their_numeric_version() {
    let migrations = vec![
        build_script("db/migrations/V10__add_paid_at.sql", ""),
        build_script("db/migrations/V2__create_orders.sql", ""),
        build_script("db/migrations/V1_1__create_customers.sql", ""),
    ];
    let sorted = sort_migrations(migrations);
    let paths: Vec<&str> = sorted.iter().map(|script| script.path.as_str()).collect();

    assert_eq!(
        paths,
        [
            "db/migrations/V1_1__create_customers.sql",
            "db/migrations/V2__create_orders.sql",
            "db/migrations/V10__add_paid_at.sql",
        ]
    );
}

/// `V2` 建立訂單表並刪掉 `note`，`V10` 加上 `paid_at`、外鍵和唯一索引，最後的結構照這個順序算出來
#[test]
fn later_migration_alters_the_table_an_earlier_one_created() {
    let migrations = vec![
        build_script(
            "db/migrations/V10__add_paid_at.sql",
            "ALTER TABLE shop.orders ADD COLUMN paid_at DATETIME NULL, ADD CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES shop.customers (id);\nCREATE UNIQUE INDEX ux_orders_paid ON shop.orders (paid_at);",
        ),
        build_script(
            "db/migrations/V2__create_orders.sql",
            "CREATE TABLE shop.orders (id BIGINT NOT NULL PRIMARY KEY, customer_id BIGINT NOT NULL, note TEXT);\nALTER TABLE shop.orders DROP COLUMN note;",
        ),
    ];
    let merged = merge_schema_sources(None, &migrations, &[]);
    let orders = &merged.tables[0];
    let columns: Vec<(&str, bool)> = orders
        .columns
        .iter()
        .map(|column| (column.name.as_str(), column.nullable))
        .collect();

    assert_eq!(orders.source_path, "db/migrations/V2__create_orders.sql");
    assert_eq!(
        columns,
        [("id", false), ("customer_id", false), ("paid_at", true)]
    );
    assert_eq!(
        orders.foreign_keys,
        [SchemaForeignKey {
            columns: vec!["customer_id".to_owned()],
            table: "shop.customers".to_owned(),
            references: vec!["id".to_owned()],
        }]
    );
    assert_eq!(
        orders.indexes,
        [
            SchemaIndex {
                name: "PRIMARY".to_owned(),
                columns: vec!["id".to_owned()],
                unique: true,
            },
            SchemaIndex {
                name: "ux_orders_paid".to_owned(),
                columns: vec!["paid_at".to_owned()],
                unique: true,
            },
        ]
    );
}

/// `V1` 建立、`V2` 刪掉的表不列出來
#[test]
fn migration_that_drops_a_table_removes_it() {
    let migrations = vec![
        build_script("V1__create.sql", "CREATE TABLE shop.legacy (id INT);"),
        build_script("V2__drop.sql", "DROP TABLE shop.legacy;"),
    ];
    let merged = merge_schema_sources(None, &migrations, &[]);

    assert_eq!(merged.tables, Vec::new());
}
