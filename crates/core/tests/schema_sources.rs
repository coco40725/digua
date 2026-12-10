use digua_core::schema::{
    SchemaColumn, SchemaForeignKey, SchemaIndex, SchemaTable, SchemaTableSource,
};
use digua_core::trace::sql::{SqlScript, merge_schema_sources, sort_migrations};

const CUSTOMERS_DUMP: &str = "
CREATE TABLE `shop`.`customers` (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255),
    team_id INT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY ux_customers_email (email),
    KEY ix_customers_team (team_id),
    CONSTRAINT fk_customers_team FOREIGN KEY (team_id) REFERENCES shop.teams (id)
) ENGINE=InnoDB;
";

fn build_script(path: &str, text: &str) -> SqlScript {
    SqlScript {
        path: path.to_owned(),
        text: text.to_owned(),
    }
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

fn list_sources(tables: &[SchemaTable]) -> Vec<(&str, SchemaTableSource, &str)> {
    tables
        .iter()
        .map(|table| {
            (
                table.name.as_str(),
                table.source,
                table.source_path.as_str(),
            )
        })
        .collect()
}

#[test]
fn dump_is_read_into_columns_indexes_and_foreign_keys() {
    let dump = build_script("schema.sql", CUSTOMERS_DUMP);
    let merged = merge_schema_sources(Some(&dump), &[], &[]);

    insta::assert_json_snapshot!(merged.tables);
}

#[test]
fn statement_the_parser_cannot_read_is_reported_and_the_rest_still_applies() {
    let dump = build_script(
        "schema.sql",
        "LOCK TABLES shop.customers WRITE GARBAGE;\nCREATE TABLE shop.products (id INT NOT NULL);",
    );
    let merged = merge_schema_sources(Some(&dump), &[], &[]);

    assert_eq!(
        list_sources(&merged.tables),
        [("shop.products", SchemaTableSource::Dump, "schema.sql")]
    );
    assert_eq!(merged.unparsed_statements.len(), 1);
    assert!(merged.unparsed_statements[0].starts_with("schema.sql: LOCK TABLES"));
}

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

#[test]
fn migration_that_drops_a_table_removes_it() {
    let migrations = vec![
        build_script("V1__create.sql", "CREATE TABLE shop.legacy (id INT);"),
        build_script("V2__drop.sql", "DROP TABLE shop.legacy;"),
    ];
    let merged = merge_schema_sources(None, &migrations, &[]);

    assert_eq!(merged.tables, Vec::new());
}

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
