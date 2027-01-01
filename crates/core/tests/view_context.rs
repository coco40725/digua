//! 不是規則：格式契約

use digua_core::query::ViewContext;
use serde_json::json;

#[test]
fn view_context_round_trips_without_losing_the_selection() {
    let stored = json!({
        "mode": "review",
        "unit": "PUT /orders/{id}",
        "selected": ["cs:Api:M:Shop.OrderService.Load"],
        "updated_at": "2026-12-08T10:00:00Z",
    });
    let context: ViewContext = serde_json::from_value(stored.clone()).unwrap();

    assert_eq!(context.selected, ["cs:Api:M:Shop.OrderService.Load"]);
    assert_eq!(serde_json::to_value(&context).unwrap(), stored);
}
