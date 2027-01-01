use digua_core::schema::{SchemaTable, SchemaTableSource};
use digua_core::trace::sql::{SqlScript, merge_schema_sources};

pub fn build_script(path: &str, text: &str) -> SqlScript {
    SqlScript {
        path: path.to_owned(),
        text: text.to_owned(),
    }
}

pub fn list_sources(tables: &[SchemaTable]) -> Vec<(&str, SchemaTableSource, &str)> {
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

pub fn merge_orders_script(changes: &str) -> Vec<SchemaTable> {
    let tables = "CREATE TABLE customers (id BIGINT NOT NULL PRIMARY KEY);\nCREATE TABLE orders (id BIGINT NOT NULL PRIMARY KEY, customer_id INT NULL, UNIQUE KEY ux_customer (customer_id), FOREIGN KEY (customer_id) REFERENCES customers (id));";
    let script = build_script(
        "db/migrations/V1__create.sql",
        &format!("{tables}\n{changes}"),
    );

    merge_schema_sources(None, &[script], &[]).tables
}
