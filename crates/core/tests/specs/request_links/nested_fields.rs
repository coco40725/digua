//! 功能：前端請求對到後端 API
//! 規則：查詢裡的巢狀欄位依型別找到對應的後端欄位，查不到型別時才照名稱找

use digua_core::link::link_requests;
use digua_core::schema::{
    EntrypointKind, GraphqlField, GraphqlOperation, OutboundRequest, RequestTarget, Snapshot,
};

use crate::fixtures::link::{build_graphql_request, list_linked_targets};
use crate::support::{build_snapshot, build_typed_entrypoint};

/// 查貨運商的 `label`，只接到 `Carrier.label`，不接同名的 `Order.label` 和 `Parcel.label`
#[test]
fn nested_field_follows_field_types_and_skips_same_named_resolvers_on_other_types() {
    assert_eq!(
        list_typed_targets(&["shipments.carrier", "shipments.carrier.label"]),
        ["Query.shipments", "Carrier.label"]
    );
}

/// 包裹是清單，查裡面的 `label` 接到 `Parcel.label`
#[test]
fn nested_field_under_a_list_field_uses_the_element_type() {
    assert_eq!(
        list_typed_targets(&["shipments.parcels", "shipments.parcels.label"]),
        ["Query.shipments", "Parcel.label"]
    );
}

/// 不知道 `insurer` 是什麼型別，三個叫 `label` 的欄位都接上
#[test]
fn nested_field_under_a_field_missing_from_the_type_table_falls_back_to_the_name() {
    assert_eq!(
        list_typed_targets(&["shipments.insurer", "shipments.insurer.label"]),
        [
            "Query.shipments",
            "Carrier.label",
            "Order.label",
            "Parcel.label"
        ]
    );
}

/// 查訂單明細的 `discount`，同時接到 `Query.orders` 和 `OrderLine.discount`
#[test]
fn nested_field_links_to_a_resolver_of_that_field_on_a_non_root_type() {
    let mut request = build_graphql_request(GraphqlOperation::Query, &["orders"]);

    if let RequestTarget::Graphql { nested_fields, .. } = &mut request.target {
        nested_fields.push("orders.lines.discount".to_owned());
        nested_fields.push("orders.lines.id".to_owned());
    }

    assert_eq!(
        list_linked_targets(request),
        ["Query.orders", "OrderLine.discount"]
    );
}

/// 客戶底下的 `orders` 不會接到最上層的 `Query.orders`
#[test]
fn nested_field_does_not_link_to_a_root_field_of_the_same_name() {
    let mut request = build_graphql_request(GraphqlOperation::Query, &["customers"]);

    if let RequestTarget::Graphql { nested_fields, .. } = &mut request.target {
        nested_fields.push("customers.orders".to_owned());
    }

    assert_eq!(list_linked_targets(request), Vec::<String>::new());
}

fn build_typed_backend(request: OutboundRequest) -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint(
            "Query.shipments",
            "Query.shipments",
            EntrypointKind::Graphql,
        ),
        build_typed_entrypoint("Carrier.label", "Carrier.label", EntrypointKind::Graphql),
        build_typed_entrypoint("Order.label", "Order.label", EntrypointKind::Graphql),
        build_typed_entrypoint("Parcel.label", "Parcel.label", EntrypointKind::Graphql),
    ];
    let mut snapshot = build_snapshot(symbols, Vec::new());

    snapshot.outbound_requests = vec![request];
    snapshot.graphql_fields = [
        ("Query", "shipments", "Shipment"),
        ("Shipment", "carrier", "Carrier"),
        ("Shipment", "parcels", "Parcel"),
    ]
    .into_iter()
    .map(|(owner, name, returns)| GraphqlField {
        owner: owner.to_owned(),
        name: name.to_owned(),
        returns: returns.to_owned(),
    })
    .collect();

    snapshot
}

fn build_shipments_request(nested_fields: &[&str]) -> OutboundRequest {
    let mut request = build_graphql_request(GraphqlOperation::Query, &["shipments"]);

    if let RequestTarget::Graphql {
        nested_fields: fields,
        ..
    } = &mut request.target
    {
        fields.extend(nested_fields.iter().map(|field| (*field).to_owned()));
    }

    request
}

fn list_typed_targets(nested_fields: &[&str]) -> Vec<String> {
    let request = build_shipments_request(nested_fields);
    let linked = link_requests(&build_typed_backend(request));

    linked.edges.into_iter().map(|edge| edge.to).collect()
}
