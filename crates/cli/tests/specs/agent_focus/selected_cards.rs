//! 功能：agent 聚焦
//! 規則：沒指定選取時，選起點；有指定就照指定的選，那張卡也會放上來

use serde_json::json;

use crate::fixtures::focus::read_saved_focus;
use crate::fixtures::sample_report::{UPDATE_API, run_digua, write_report};

/// 起點、顯示、展開、選取一次都給，全部生效，原本寫的目標也照樣記下來
#[test]
fn seeds_shown_cards_expanded_members_and_selections_combine() {
    let report = tempfile::tempdir().unwrap();

    write_report(report.path()).unwrap();

    let output = run_digua(
        report.path(),
        &[
            "focus",
            "--seed",
            "table:orders",
            "--show",
            "card:cs:Shop.InvoiceService",
            "--expand",
            "OrderRepository.Save",
            "--select",
            "PUT /orders/{id}",
        ],
    )
    .unwrap();
    let saved = read_saved_focus(report.path());

    assert_eq!(output.status.code(), Some(0));
    assert!(
        saved["cards"]
            .as_array()
            .unwrap()
            .contains(&json!("cs:Shop.InvoiceService"))
    );
    assert_eq!(
        saved["selected"],
        json!([{ "card": "cs:Shop.OrderController", "member": UPDATE_API }])
    );
    assert_eq!(
        saved["request"],
        json!({
            "seeds": ["table:orders"],
            "show": ["card:cs:Shop.InvoiceService"],
            "expand": ["OrderRepository.Save"],
            "select": ["PUT /orders/{id}"],
        })
    );
}
