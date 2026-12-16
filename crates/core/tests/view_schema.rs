mod support;

use digua_core::query::{FocusRequest, ViewContext, build_focus};
use digua_core::schema::{
    BoundaryCheck, BoundaryConfig, BoundaryConfigStatus, BoundaryRule, Snapshot,
};
use digua_core::schema::{
    Edge, EdgeKind, EdgeResolution, EntrypointKind, Evidence, ProjectEntry, ProjectStatus,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{
    ComplexityMetric, ComplexityRule, RuleSeverity, SystemRegion, UnusedImportRule,
};
use digua_core::view::{
    ReportExtensions, ReportInputs, build_view_data, compose_report_extensions,
};
use serde_json::{Map, Value};
use support::{build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const VIEW_DATA_SCHEMA: &str = "view-data.schema.json";
const SNAPSHOT_SCHEMA: &str = "snapshot.schema.json";
const FOCUS_SCHEMA: &str = "focus.schema.json";
const VIEW_DATA_SCHEMA_TEXT: &str = include_str!("../../../schemas/view-data.schema.json");
const SNAPSHOT_SCHEMA_TEXT: &str = include_str!("../../../schemas/snapshot.schema.json");
const FOCUS_SCHEMA_TEXT: &str = include_str!("../../../schemas/focus.schema.json");
const CONTEXT_SCHEMA: &str = "context.schema.json";
const CONTEXT_SCHEMA_TEXT: &str = include_str!("../../../schemas/context.schema.json");
const DEMO_VIEW_DATA_TEXT: &str = include_str!("../../../viewer/demo/report.json");
const DEMO_FOCUS_TEXT: &str = include_str!("../../../viewer/demo/focus.json");
const DEMO_HEAD_SNAPSHOT_TEXT: &str =
    include_str!("../../../viewer/e2e/fixtures/head-snapshot.json");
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
        (FOCUS_SCHEMA, FOCUS_SCHEMA_TEXT),
        (CONTEXT_SCHEMA, CONTEXT_SCHEMA_TEXT),
    ]
    .into_iter()
    .map(|(file_name, text)| (file_name.to_owned(), load_schema(file_name, text)))
    .collect()
}

fn validate_view_data(view_data: &Value) -> Option<String> {
    validate_against(VIEW_DATA_SCHEMA, view_data)
}

fn validate_against(schema_name: &str, document: &Value) -> Option<String> {
    let schemas = load_schemas();

    find_problem(document, &schemas[schema_name], &schemas, "$")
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
fn focus_built_from_seeds_shows_and_selections_matches_the_schema() {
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
    let view_data = build_view_data(&report, (&head, &head), ReportExtensions::default());
    let request = FocusRequest {
        seeds: vec!["OrderService.Load".to_owned(), "Gone.Method".to_owned()],
        show: vec!["card:table:orders".to_owned()],
        expand: Vec::new(),
        select: vec!["table:orders".to_owned()],
        depth: Some(2),
    };
    let focus = build_focus(&view_data, "orders", request, "2026-12-10T10:00:00Z");
    let focus_json = serde_json::to_value(&focus).unwrap();

    assert_eq!(focus_json["unresolved"].as_array().map(Vec::len), Some(1));
    assert_eq!(validate_against(FOCUS_SCHEMA, &focus_json), None);
}

#[test]
fn focus_field_outside_the_schema_is_reported() {
    let focus = serde_json::json!({
        "version": 1, "name": "orders", "created_at": "", "head": "", "request": {},
        "cards": [], "members": [], "selected": [], "unresolved": [], "unreached": [],
        "truncated": false, "node_limit": 300, "cut_at": [], "edges": []
    });

    assert!(
        validate_against(FOCUS_SCHEMA, &focus).is_some_and(|problem| problem.contains("edges"))
    );
}

#[test]
fn view_context_with_and_without_an_agent_focus_matches_the_schema() {
    let focused = ViewContext {
        mode: "architecture".to_owned(),
        unit: None,
        selected: vec!["class:cs:Shop.Api.Orders.OrderAudit".to_owned()],
        focus: Some("order-audit".to_owned()),
        updated_at: "2026-12-10T10:00:00Z".to_owned(),
    };
    let left = ViewContext {
        focus: None,
        ..focused.clone()
    };
    let problems = [focused, left].map(|context| {
        validate_against(
            CONTEXT_SCHEMA,
            &serde_json::to_value(context).unwrap_or(Value::Null),
        )
    });

    assert_eq!(problems, [None, None]);
}

#[test]
fn demo_focus_matches_the_schema() {
    assert_eq!(
        validate_against(FOCUS_SCHEMA, &parse_json(DEMO_FOCUS_TEXT)),
        None
    );
}

fn build_demo_view_data() -> Value {
    let head: Snapshot = serde_json::from_str(DEMO_HEAD_SNAPSHOT_TEXT)
        .unwrap_or_else(|_| build_snapshot(Vec::new(), Vec::new()));
    let report = trace_impact(&head, &head);
    let extensions = compose_report_extensions(&head, &head, ReportInputs::default());
    let view_data = build_view_data(&report, (&head, &head), extensions);

    serde_json::to_value(view_data).unwrap_or(Value::Null)
}

#[test]
fn isolated_units_and_skipped_counts_match_the_schema() {
    let mut view_data = build_demo_view_data();
    let root_level = &mut view_data["architecture"]["dependencies"]["levels"][0];

    root_level["units"][0]["isolated"] = Value::Bool(true);

    assert_eq!(
        view_data["architecture"]["dependencies"]["skipped_test_classes"],
        1
    );
    assert_eq!(validate_view_data(&view_data), None);
}

fn build_ruled_frontend() -> Snapshot {
    let button = "ts:web/src/components/Button.tsx:Button";
    let order = "ts:web/src/model/order.ts:order";
    let symbols = [
        (button, "web/src/components/Button.tsx"),
        (order, "web/src/model/order.ts"),
    ]
    .into_iter()
    .map(|(id, path)| {
        let mut symbol = build_symbol(id, "same");

        path.clone_into(&mut symbol.location.path);

        symbol
    })
    .collect();
    let mut snapshot = build_snapshot(symbols, vec![build_edge(button, order, EdgeKind::Calls)]);
    let check = BoundaryCheck {
        from: "web/src/components/Button.tsx".to_owned(),
        to: "web/src/model/order.ts".to_owned(),
        violation: true,
    };

    snapshot.projects = vec![ProjectEntry {
        path: "web/tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];
    snapshot.boundary_configs = vec![BoundaryConfig {
        tool: "dependency-cruiser".to_owned(),
        path: "web/.dependency-cruiser.cjs".to_owned(),
        status: BoundaryConfigStatus::Read,
        reason: None,
        rules: vec![BoundaryRule {
            name: "components-not-model".to_owned(),
            comment: Some("components only take props".to_owned()),
            checks: vec![check],
            namespaces: None,
        }],
        skipped_rules: vec!["no-circular".to_owned()],
    }];

    snapshot
}

#[test]
fn boundary_rules_and_the_lines_they_check_match_the_schema() {
    let snapshot = build_ruled_frontend();
    let report = trace_impact(&snapshot, &snapshot);
    let extensions = compose_report_extensions(&snapshot, &snapshot, ReportInputs::default());
    let view_data =
        serde_json::to_value(build_view_data(&report, (&snapshot, &snapshot), extensions))
            .unwrap_or(Value::Null);
    let dependencies = &view_data["architecture"]["dependencies"];

    assert_eq!(
        dependencies["levels"][0]["edges"][0]["violated_rules"][0],
        0
    );
    assert_eq!(
        dependencies["boundary_configs"][0]["skipped_rules"][0],
        "no-circular"
    );
    assert_eq!(validate_view_data(&view_data), None);
}

#[test]
fn complexity_rules_from_the_lint_config_match_the_schema() {
    let snapshot = build_ruled_frontend();
    let report = trace_impact(&snapshot, &snapshot);
    let exempted = ComplexityRule {
        region: SystemRegion::Frontend,
        tool: "oxlint".to_owned(),
        config: "web/.oxlintrc.json".to_owned(),
        rule: "sonarjs/cognitive-complexity".to_owned(),
        metric: ComplexityMetric::Cognitive,
        severity: RuleSeverity::Off,
        threshold: None,
        default_threshold: false,
        files: vec!["**/*.test.ts".to_owned()],
    };
    let limited = ComplexityRule {
        severity: RuleSeverity::Error,
        threshold: Some(15),
        default_threshold: true,
        files: Vec::new(),
        ..exempted.clone()
    };
    let inputs = ReportInputs {
        complexity_rules: vec![limited, exempted],
        ..ReportInputs::default()
    };
    let extensions = compose_report_extensions(&snapshot, &snapshot, inputs);
    let view_data =
        serde_json::to_value(build_view_data(&report, (&snapshot, &snapshot), extensions))
            .unwrap_or(Value::Null);

    assert_eq!(
        view_data["coverage"]["complexity_rules"][0]["threshold"],
        15
    );
    assert_eq!(validate_view_data(&view_data), None);
}

#[test]
fn unused_import_rules_from_lint_and_build_settings_match_the_schema() {
    let snapshot = build_ruled_frontend();
    let report = trace_impact(&snapshot, &snapshot);
    let preset = UnusedImportRule {
        region: SystemRegion::Frontend,
        tool: "eslint".to_owned(),
        config: "web/eslint.config.js".to_owned(),
        rule: "@typescript-eslint/no-unused-vars".to_owned(),
        severity: RuleSeverity::Error,
        preset: Some("tseslint.configs.recommended".to_owned()),
        enforced_in_build: false,
        documentation_file: false,
        files: Vec::new(),
    };
    let using = UnusedImportRule {
        region: SystemRegion::Backend,
        tool: ".editorconfig".to_owned(),
        config: ".editorconfig".to_owned(),
        rule: "IDE0005".to_owned(),
        severity: RuleSeverity::Off,
        preset: None,
        enforced_in_build: true,
        documentation_file: true,
        files: vec!["Migrations/**.cs".to_owned()],
    };
    let inputs = ReportInputs {
        unused_import_rules: vec![preset, using],
        ..ReportInputs::default()
    };
    let extensions = compose_report_extensions(&snapshot, &snapshot, inputs);
    let view_data =
        serde_json::to_value(build_view_data(&report, (&snapshot, &snapshot), extensions))
            .unwrap_or(Value::Null);

    assert_eq!(
        view_data["coverage"]["unused_import_rules"][1]["enforced_in_build"],
        true
    );
    assert_eq!(validate_view_data(&view_data), None);
}

fn build_cycle_snapshot() -> Snapshot {
    let load = "cs:Ims.Service:M:Ims.Service.Orders.OrderService.Load";
    let check = "cs:Ims.Core:M:Ims.Core.Rules.OrderRule.Check";
    let find = "cs:Ims.Core:M:Ims.Core.Orders.OrderStore.Find";
    let located_call = Edge {
        evidence: Some(Evidence {
            path: "Ims.Core/Rules/OrderRule.cs".to_owned(),
            line: 12,
            touch_lines: Vec::new(),
        }),
        ..build_edge(check, load, EdgeKind::Calls)
    };
    let symbols = [load, check, find]
        .into_iter()
        .map(|id| build_symbol(id, "same"))
        .collect();
    let edges = vec![
        build_edge(load, find, EdgeKind::Calls),
        build_edge(load, check, EdgeKind::Calls),
        located_call,
    ];
    let mut head = build_snapshot(symbols, edges);

    head.projects = ["Ims.Service", "Ims.Core"]
        .into_iter()
        .map(|name| ProjectEntry {
            path: format!("{name}/{name}.csproj"),
            assembly: Some(name.to_owned()),
            status: ProjectStatus::Analyzed,
            reason: None,
            references: Vec::new(),
        })
        .collect();

    head
}

#[test]
fn cycle_breaks_with_their_reference_sites_match_the_schema() {
    let head = build_cycle_snapshot();
    let report = trace_impact(&head, &head);
    let extensions = compose_report_extensions(&head, &head, ReportInputs::default());
    let view_data = build_view_data(&report, (&head, &head), extensions);
    let view_value = serde_json::to_value(view_data).unwrap_or(Value::Null);
    let cycle_break = &view_value["architecture"]["dependencies"]["levels"][0]["cycle_breaks"][0];

    assert_eq!(cycle_break["edges"][0]["sites"][0]["line"], 12);
    assert_eq!(validate_view_data(&view_value), None);
}

#[test]
fn a_structural_implementation_matches_the_schema() {
    let save = "ts:web/src/port.ts:SyncPort.save";
    let create_port = "ts:web/src/session.ts:createPort";
    let mut builder = build_symbol(create_port, "same");
    let structural_edge = Edge {
        resolution: EdgeResolution::Structural,
        ..build_edge(save, create_port, EdgeKind::Implements)
    };

    "web/src/session.ts".clone_into(&mut builder.location.path);

    let mut head = build_snapshot(vec![builder], vec![structural_edge]);

    head.projects = vec![ProjectEntry {
        path: "web/tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    let report = trace_impact(&head, &head);
    let view_data = build_view_data(&report, (&head, &head), ReportExtensions::default());
    let view_value = serde_json::to_value(view_data).unwrap_or(Value::Null);
    let structural_uses = view_value["architecture"]["map"]["projects"][0]["modules"]
        .as_array()
        .into_iter()
        .flatten()
        .flat_map(|module| module["classes"].as_array().into_iter().flatten())
        .flat_map(|class| class["uses"].as_array().into_iter().flatten())
        .filter(|class_use| class_use["structural"] == Value::Bool(true))
        .count();

    assert_eq!(structural_uses, 1);
    assert_eq!(validate_view_data(&view_value), None);
}
