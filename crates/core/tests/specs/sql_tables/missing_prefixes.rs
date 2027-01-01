//! 功能：從 SQL 找出讀寫哪張表
//! 規則：同一張表有時寫前綴、有時沒寫，而且只對得到一張有前綴的表時，當成同一張

use digua_core::graph::TableAliases;
use digua_core::query::{build_view_graph_index, list_table_users};
use digua_core::trace::sql::SqlOperation;

use crate::fixtures::table_aliases::{
    MIXED_SPELLINGS, READER, WRITER, build_mixed_spelling_view, list_table_node_ids,
};

/// `creative` 和 `CREATIVE` 都算 `adexchange.creative`；`campaign` 沒單獨出現過，照原樣留著
#[test]
fn an_unqualified_name_with_one_qualified_spelling_becomes_that_spelling() {
    let aliases = TableAliases::new(["creative", "adexchange.creative", "adexchange.campaign"]);

    assert_eq!(aliases.resolve("creative"), "adexchange.creative");
    assert_eq!(aliases.resolve("CREATIVE"), "adexchange.creative");
    assert_eq!(aliases.resolve("campaign"), "campaign");
}

/// 一個方法讀 `creative`，另一個改 `adexchange.creative`，圖上只有一張表，讀取和修改都記在它上面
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

/// 查誰用了 `adexchange.creative`，兩種寫法的方法都找得到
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
