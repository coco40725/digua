use digua_core::query::{Note, NoteTarget, ViewContext};
use serde_json::json;

#[test]
fn note_round_trips_with_an_externally_tagged_target() {
    let stored = json!([{
        "id": "n1",
        "target": { "table": "orders" },
        "text": "只有 Save 會寫這張表",
        "author": "agent",
        "created_at": "2026-12-08T10:00:00Z",
    }]);
    let notes: Vec<Note> = serde_json::from_value(stored.clone()).unwrap();

    assert_eq!(notes[0].target, NoteTarget::Table("orders".to_owned()));
    assert_eq!(serde_json::to_value(&notes).unwrap(), stored);
}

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
