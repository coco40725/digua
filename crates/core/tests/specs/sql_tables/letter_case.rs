//! 功能：從 SQL 找出讀寫哪張表
//! 規則：表名只差大小寫時算同一張，用出現最多次的寫法

use digua_core::graph::TableAliases;

/// `creative` 出現兩次、`Creative` 一次，都顯示 `creative`
#[test]
fn names_that_differ_only_in_case_take_the_most_used_spelling() {
    let aliases = TableAliases::new(["Creative", "creative", "creative"]);

    assert_eq!(aliases.resolve("Creative"), "creative");
}
