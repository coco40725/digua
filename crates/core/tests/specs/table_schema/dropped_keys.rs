//! 功能：讀出資料表結構
//! 規則：migration 刪掉外鍵、索引或主鍵時，只拿掉指定的那個

use digua_core::schema::{SchemaForeignKey, SchemaTable};

use crate::fixtures::schema_sources::merge_orders_script;

/// 三個外鍵刪掉兩個，其中一個沒取名、用 MySQL 自動產生的名字刪，剩下 `agent_id` 那個
#[test]
fn dropped_foreign_key_goes_away_and_the_others_stay() {
    let tables = merge_orders_script(
        "ALTER TABLE orders ADD COLUMN payer_id INT, ADD COLUMN agent_id INT, ADD CONSTRAINT fk_payer FOREIGN KEY (payer_id) REFERENCES customers (id), ADD CONSTRAINT fk_agent FOREIGN KEY (agent_id) REFERENCES customers (id);\nALTER TABLE orders DROP FOREIGN KEY `FK_payer`, DROP FOREIGN KEY orders_ibfk_1;",
    );
    let kept: Vec<&str> = tables[1]
        .foreign_keys
        .iter()
        .map(|key| key.columns[0].as_str())
        .collect();

    assert_eq!(kept, ["agent_id"]);
}

/// 刪掉再重建的訂單表只有一個外鍵，用新名字刪掉後就沒有外鍵了
#[test]
fn recreated_table_forgets_the_old_foreign_key_names() {
    let tables = merge_orders_script(
        "DROP TABLE orders;\nCREATE TABLE orders (id INT, buyer_id INT, CONSTRAINT fk_buyer FOREIGN KEY (buyer_id) REFERENCES customers (id));\nALTER TABLE orders DROP FOREIGN KEY fk_buyer;",
    );

    assert_eq!(tables[1].foreign_keys, [] as [SchemaForeignKey; 0]);
}

/// 四種刪索引的寫法都只刪掉指定的索引，其他索引還在
#[test]
fn dropped_index_goes_away_in_every_spelling() {
    let added = "ALTER TABLE orders ADD KEY ix_kept (id), ADD KEY ix_gone (id);";

    for dropped in [
        "ALTER TABLE orders DROP INDEX ix_gone;",
        "ALTER TABLE orders DROP KEY `ix_gone`;",
        "DROP INDEX ix_gone ON orders;",
        "ALTER TABLE orders DROP CONSTRAINT ix_gone;",
    ] {
        let tables = merge_orders_script(&format!("{added}\n{dropped}"));

        assert_eq!(
            list_index_names(&tables[1]),
            ["PRIMARY", "ux_customer", "ix_kept"],
            "{dropped}"
        );
    }
}

/// 主鍵從 `id` 換成 `customer_id`，欄位標記和索引都換過去
#[test]
fn replaced_primary_key_moves_to_the_new_columns() {
    let tables =
        merge_orders_script("ALTER TABLE orders DROP PRIMARY KEY, ADD PRIMARY KEY (customer_id);");
    let primary: Vec<bool> = tables[1]
        .columns
        .iter()
        .map(|column| column.primary_key)
        .collect();

    assert_eq!(primary, [false, true]);
    assert_eq!(list_index_names(&tables[1]), ["ux_customer", "PRIMARY"]);
}

fn list_index_names(table: &SchemaTable) -> Vec<&str> {
    table
        .indexes
        .iter()
        .map(|index| index.name.as_str())
        .collect()
}
