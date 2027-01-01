//! 功能：讀出資料表結構
//! 規則：沒有結構來源、只在 SQL 裡看到的表也會列出來，欄位取自 SQL 用過的名稱

use digua_core::schema::{SchemaColumn, SchemaTable, SchemaTableSource};
use digua_core::view::{ReportInputs, compose_report_extensions};

use crate::fixtures::sql_only_tables::build_sql_snapshot;

/// 三句 SQL 碰到同一張表，列出用過的四個欄位，`Name` 和 `name` 只列一次，沒有型別、索引和外鍵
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
