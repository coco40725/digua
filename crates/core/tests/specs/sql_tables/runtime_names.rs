//! 功能：從 SQL 找出讀寫哪張表
//! 規則：表名或欄位名有一段執行時才知道，那一段寫成 `*`；整個都不知道就不列

use digua_core::trace::sql::SqlOperation;

use super::{build_usage, describe_accesses, list_usages};

/// 表名是 `report_day_` 後面接變數：列成 `report_day_*`
#[test]
fn placeholder_in_table_name_becomes_a_wildcard() {
    let accesses = describe_accesses("SELECT id FROM report_day___digua_hole__");

    assert_eq!(
        accesses,
        [("report_day_*".to_owned(), SqlOperation::Select, false)]
    );
}

/// 整個表名都是變數：不列，前面有寫 schema 也一樣
#[test]
fn a_table_name_that_is_wholly_a_placeholder_is_left_out() {
    let whole =
        describe_accesses("SELECT EXISTS(SELECT 1 FROM __digua_hole__ WHERE Name = @Name);");
    let qualified = describe_accesses(
        "UPDATE adexchange.__digua_hole__ SET __digua_hole__ = @NewJsonString WHERE __digua_hole__ = @PrimaryKey;",
    );

    assert_eq!(whole, []);
    assert_eq!(qualified, []);
}

/// 查詢的欄位和條件裡夾著變數：查到的兩張表照樣列出來
#[test]
fn placeholders_standing_alone_are_dropped_before_parsing() {
    let accesses = describe_accesses(
        "SELECT __digua_hole__, SUM(fLandingClick) AS fLandingClick FROM ( SELECT DATE(LogTime) AS LogTime, c.CreativeID, __digua_hole__fLandingClick FROM dsp_report.landing_osdevice_cache c JOIN dsp_report.synced_creative s ON c.CreativeID = s.CreativeId WHERE s.AdvertiserId IN @AdvertiserIds __digua_hole__ ) x GROUP BY __digua_hole__, LogTime",
    );

    assert_eq!(
        accesses,
        [
            (
                "dsp_report.landing_osdevice_cache".to_owned(),
                SqlOperation::Select,
                false
            ),
            (
                "dsp_report.synced_creative".to_owned(),
                SqlOperation::Select,
                false
            ),
        ]
    );
}

/// `UPDATE` 的欄位裡夾著變數：寫明的欄位照列，`customLabel` 後面接變數的列成 `customLabel*`
#[test]
fn placeholder_columns_are_left_out_but_named_columns_stay() {
    let usages = list_usages(
        "UPDATE adexchange.campaign SET __digua_hole__ name = @Name, UnitPrice = @UnitPrice WHERE campid = @Campid;",
    );
    let partial =
        list_usages("UPDATE shop.items SET customLabel__digua_hole__ = @Label WHERE id = @Id");

    assert_eq!(
        usages,
        [build_usage(
            "adexchange.campaign",
            SqlOperation::Update,
            &["name", "UnitPrice"]
        )]
    );
    assert_eq!(
        partial,
        [build_usage(
            "shop.items",
            SqlOperation::Update,
            &["customLabel*"]
        )]
    );
}
