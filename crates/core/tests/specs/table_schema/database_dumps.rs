//! 功能：讀出資料表結構
//! 規則：從資料庫匯出的 SQL 檔讀出每張表的欄位、索引和外鍵

use digua_core::trace::sql::merge_schema_sources;

use crate::fixtures::schema_sources::build_script;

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

/// 客戶表讀出四個欄位的型別、可不可以是空的、主鍵，三個索引，以及連到團隊表的外鍵
#[test]
fn dump_is_read_into_columns_indexes_and_foreign_keys() {
    let dump = build_script("schema.sql", CUSTOMERS_DUMP);
    let merged = merge_schema_sources(Some(&dump), &[], &[]);

    insta::assert_json_snapshot!(merged.tables);
}
