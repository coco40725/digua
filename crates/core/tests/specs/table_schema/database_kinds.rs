//! 功能：讀出資料表結構
//! 規則：報告列出新版本用到的資料庫種類，重複的只列一次

use digua_core::view::compose_report_extensions;

use crate::fixtures::extensions::{build_inputs, build_shop_snapshot};

/// 新版本讀到一次 SQL Server、兩次 MySQL，列出 MySQL 和 SQL Server 各一次
#[test]
fn database_kinds_of_the_head_are_listed_once_each() {
    let base = build_shop_snapshot();
    let mut head = build_shop_snapshot();

    head.database_kinds = ["sql-server", "mysql", "mysql"].map(str::to_owned).into();

    let extensions = compose_report_extensions(&base, &head, build_inputs());

    assert_eq!(extensions.database_kinds, ["mysql", "sql-server"]);
}

/// 只有舊版本用 MySQL 時，不列任何種類
#[test]
fn database_kinds_only_in_the_base_are_not_reported() {
    let mut base = build_shop_snapshot();
    let head = build_shop_snapshot();

    base.database_kinds = vec!["mysql".to_owned()];

    let extensions = compose_report_extensions(&base, &head, build_inputs());

    assert_eq!(extensions.database_kinds, Vec::<String>::new());
}
