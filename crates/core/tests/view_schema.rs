mod support;

use digua_core::schema::{EdgeKind, EntrypointKind};
use digua_core::trace::trace_impact;
use digua_core::view::feature::{FeatureRequest, FeatureSeed, build_feature_view};
use digua_core::view::{ReportExtensions, build_view_data};
use serde_json::{Map, Value};
use support::{build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const VIEW_DATA_SCHEMA: &str = "view-data.schema.json";
const SNAPSHOT_SCHEMA: &str = "snapshot.schema.json";
const VIEW_DATA_SCHEMA_TEXT: &str = include_str!("../../../schemas/view-data.schema.json");
const SNAPSHOT_SCHEMA_TEXT: &str = include_str!("../../../schemas/snapshot.schema.json");
const DEMO_VIEW_DATA_TEXT: &str = include_str!("../../../viewer/demo/report.json");
const LOCAL_REFERENCE: &str = "\"$ref\": \"#/";

fn parse_json(text: &str) -> Value {
    serde_json::from_str(text).unwrap_or(Value::Null)
}

fn resolve_reference<'schema>(
    reference: &str,
    schemas: &'schema Map<String, Value>,
) -> Option<&'schema Value> {
    let (file_name, pointer) = reference.split_once('#')?;

    schemas.get(file_name)?.pointer(pointer)
}

fn find_problem(
    value: &Value,
    rule: &Value,
    schemas: &Map<String, Value>,
    at: &str,
) -> Option<String> {
    if let Some(reference) = rule.get("$ref").and_then(Value::as_str) {
        let Some(target) = resolve_reference(reference, schemas) else {
            return Some(format!("{at}: {reference} does not resolve"));
        };

        return find_problem(value, target, schemas, at);
    }

    if let Some(choices) = rule.get("anyOf").and_then(Value::as_array) {
        let is_matched = choices
            .iter()
            .any(|choice| find_problem(value, choice, schemas, at).is_none());

        return (!is_matched).then(|| format!("{at}: matches no anyOf choice"));
    }

    if let Some(problem) = find_scalar_problem(value, rule, at) {
        return Some(problem);
    }

    match value {
        Value::Object(fields) => find_object_problem(fields, rule, schemas, at),
        Value::Array(items) => find_array_problem(items, rule, schemas, at),
        _ => None,
    }
}

fn find_scalar_problem(value: &Value, rule: &Value, at: &str) -> Option<String> {
    let allowed = rule.get("enum").and_then(Value::as_array);
    let type_name = rule.get("type").and_then(Value::as_str);

    if rule.get("const").is_some_and(|expected| expected != value) {
        return Some(format!("{at}: expected {}", rule["const"]));
    }

    if allowed.is_some_and(|choices| !choices.contains(value)) {
        return Some(format!("{at}: {value} is not one of the allowed values"));
    }

    type_name
        .filter(|expected| !is_type(value, expected))
        .map(|expected| format!("{at}: expected {expected}, found {value}"))
}

fn is_type(value: &Value, type_name: &str) -> bool {
    match type_name {
        "object" => value.is_object(),
        "array" => value.is_array(),
        "string" => value.is_string(),
        "integer" => value.is_u64() || value.is_i64(),
        "boolean" => value.is_boolean(),
        "null" => value.is_null(),
        _ => true,
    }
}

fn find_object_problem(
    fields: &Map<String, Value>,
    rule: &Value,
    schemas: &Map<String, Value>,
    at: &str,
) -> Option<String> {
    let empty = Map::new();
    let properties = rule
        .get("properties")
        .and_then(Value::as_object)
        .unwrap_or(&empty);
    let required = rule
        .get("required")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let missing = required
        .iter()
        .filter_map(Value::as_str)
        .find(|name| !fields.contains_key(*name));

    if let Some(name) = missing {
        return Some(format!("{at}: missing {name}"));
    }

    fields.iter().find_map(|(name, field)| {
        let field_at = format!("{at}.{name}");

        match properties
            .get(name)
            .or_else(|| rule.get("additionalProperties"))
        {
            Some(Value::Bool(false)) => Some(format!("{field_at}: not in the schema")),
            Some(field_rule) => find_problem(field, field_rule, schemas, &field_at),
            None => None,
        }
    })
}

fn find_array_problem(
    items: &[Value],
    rule: &Value,
    schemas: &Map<String, Value>,
    at: &str,
) -> Option<String> {
    let item_rule = rule.get("items")?;

    items
        .iter()
        .enumerate()
        .find_map(|(index, item)| find_problem(item, item_rule, schemas, &format!("{at}[{index}]")))
}

fn load_schema(file_name: &str, text: &str) -> Value {
    let qualified_reference = format!("\"$ref\": \"{file_name}#/");

    parse_json(&text.replace(LOCAL_REFERENCE, &qualified_reference))
}

fn load_schemas() -> Map<String, Value> {
    [
        (SNAPSHOT_SCHEMA, SNAPSHOT_SCHEMA_TEXT),
        (VIEW_DATA_SCHEMA, VIEW_DATA_SCHEMA_TEXT),
    ]
    .into_iter()
    .map(|(file_name, text)| (file_name.to_owned(), load_schema(file_name, text)))
    .collect()
}

fn validate_view_data(view_data: &Value) -> Option<String> {
    let schemas = load_schemas();

    find_problem(view_data, &schemas[VIEW_DATA_SCHEMA], &schemas, "$")
}

#[test]
fn view_data_built_from_snapshots_matches_the_schema() {
    let page = "ts:web/src/App.tsx:route:/orders";
    let service = "cs:Api:M:Shop.OrderService.Load";
    let base = build_snapshot(
        vec![
            build_typed_entrypoint(page, "/orders", EntrypointKind::Page),
            build_symbol(service, "before"),
        ],
        vec![build_edge(page, service, EdgeKind::Requests)],
    );
    let mut head = base.clone();

    head.symbols[1].body_hash = "after".to_owned();
    head.db_access = vec![build_db_access(service, "UPDATE orders SET total = 1")];

    let report = trace_impact(&base, &head);
    let view_data = build_view_data(&report, (&base, &head), ReportExtensions::default());

    assert_eq!(
        validate_view_data(&serde_json::to_value(&view_data).unwrap()),
        None
    );
}

#[test]
fn demo_view_data_matches_the_schema() {
    let demo = parse_json(DEMO_VIEW_DATA_TEXT);

    assert_eq!(validate_view_data(&demo), None);
}

#[test]
fn field_outside_the_schema_is_reported() {
    let mut demo = parse_json(DEMO_VIEW_DATA_TEXT);

    demo["nodes"][0]["walked_by_viewer"] = Value::Bool(true);

    assert!(validate_view_data(&demo).is_some_and(|problem| problem.contains("walked_by_viewer")));
}

#[test]
fn feature_view_data_matches_the_schema() {
    let page = "ts:web/src/App.tsx:route:/orders";
    let service = "cs:Api:M:Shop.OrderService.Load";
    let mut head = build_snapshot(
        vec![
            build_typed_entrypoint(page, "/orders", EntrypointKind::Page),
            build_symbol(service, "same"),
        ],
        vec![build_edge(page, service, EdgeKind::Requests)],
    );

    head.db_access = vec![build_db_access(service, "UPDATE orders SET total = 1")];

    let report = trace_impact(&head, &head);
    let source = build_view_data(&report, (&head, &head), ReportExtensions::default());
    let request = FeatureRequest {
        name: "orders".to_owned(),
        created_at: "2026-12-10T10:00:00Z".to_owned(),
        seeds: vec![FeatureSeed {
            target: "OrderService.Load".to_owned(),
            nodes: vec![service.to_owned()],
        }],
    };
    let feature = serde_json::to_value(build_feature_view(&source, request)).unwrap();

    assert_eq!(feature["kind"], "feature");
    assert_eq!(
        feature["feature"]["paths"].as_array().map(Vec::len),
        Some(2)
    );
    assert_eq!(validate_view_data(&feature), None);
}
