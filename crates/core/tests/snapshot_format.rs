//! 不是規則：格式契約

use digua_core::schema::{
    EdgeResolution, EntrypointKind, ExternalCallKind, GraphqlOperation, ProjectStatus,
    RequestTarget, SchemaTableSource, Snapshot,
};

const SNAPSHOT_JSON: &str = r#"{
  "schema_version": 1,
  "revision": "abc123",
  "extractor": { "id": "csharp-roslyn", "version": "0.1.0" },
  "projects": [
    { "path": "Api/Api.csproj", "assembly": "Api", "status": "analyzed" },
    { "path": "Legacy/Legacy.csproj", "status": "skipped", "reason": "build failed" }
  ],
  "symbols": [
    {
      "id": "cs:Api:M:Api.UserType.#resolver(email)",
      "kind": "resolver",
      "name": "UserType.email",
      "location": { "path": "Api/UserType.cs", "start_line": 10, "end_line": 12 },
      "body_hash": "sha256:01",
      "entrypoint": { "kind": "graphql", "route": "UserType.email" },
      "doc": {
        "summary": "使用者的 email。",
        "signature": "(object context) => string",
        "params": [{ "name": "context", "type": "object" }],
        "returns": { "type": "string", "description": "email" }
      }
    }
  ],
  "edges": [
    {
      "from": "cs:Api:M:Api.UserType.#resolver(email)",
      "to": "cs:Api:M:Api.IUserRepository.Load",
      "kind": "calls",
      "resolution": "delegate",
      "evidence": { "path": "Api/UserType.cs", "line": 11 }
    }
  ],
  "db_access": [
    {
      "from": "cs:Api:M:Api.UserRepository.Load",
      "sql": "SELECT id FROM auth.users WHERE id IN @Ids",
      "connection_hint": "authConnection",
      "evidence": { "path": "Api/UserRepository.cs", "line": 20 }
    }
  ],
  "unresolved": [
    { "from": "cs:Api:M:Api.UserType.#resolver(email)", "reason": "dynamic-sql", "detail": "builder.ToString()" }
  ],
  "outbound_requests": [
    {
      "from": "ts:web/src/orders.ts:ORDERS",
      "protocol": "graphql",
      "operation": "query",
      "root_fields": ["orders"],
      "nested_fields": ["orders.lines"],
      "evidence": { "path": "web/src/orders.ts", "line": 3 }
    },
    { "from": "ts:web/src/api.ts:saveOrder", "protocol": "http", "method": "PUT", "path": "/api/orders/*" }
  ],
  "external_calls": [
    {
      "from": "cs:Api:M:Api.UserRepository.Load",
      "service": "Redis",
      "kind": "cache",
      "target": "KeyDeleteAsync user:{id}",
      "heuristic": false,
      "location": { "path": "Api/UserRepository.cs", "start_line": 22, "end_line": 22 }
    }
  ],
  "schema_tables": [
    {
      "name": "auth.users",
      "source": "ef-core",
      "source_path": "Api/UserConfiguration.cs",
      "columns": [
        { "name": "id", "type": "bigint", "nullable": false, "primary_key": true },
        { "name": "email", "type": "varchar", "nullable": true }
      ],
      "indexes": [{ "name": "PK_users", "columns": ["id"], "unique": true }],
      "foreign_keys": [{ "columns": ["team_id"], "table": "auth.teams", "references": ["id"] }]
    }
  ],
  "graphql_fields": [
    { "owner": "Query", "name": "users", "returns": "User" }
  ],
  "database_kinds": ["mysql"]
}"#;

#[test]
fn extractor_output_is_read_with_its_field_names() {
    let snapshot: Snapshot = serde_json::from_str(SNAPSHOT_JSON).unwrap();

    assert_eq!(snapshot.projects[1].status, ProjectStatus::Skipped);
    assert_eq!(
        snapshot.symbols[0].entrypoint.as_ref().unwrap().kind,
        EntrypointKind::Graphql
    );
    assert_eq!(snapshot.edges[0].resolution, EdgeResolution::Delegate);
    assert_eq!(snapshot.symbols[0].location.start_line, 10);
}

#[test]
fn snapshot_written_back_keeps_every_field() {
    let snapshot: Snapshot = serde_json::from_str(SNAPSHOT_JSON).unwrap();
    let written = serde_json::to_value(&snapshot).unwrap();
    let original: serde_json::Value = serde_json::from_str(SNAPSHOT_JSON).unwrap();

    assert_eq!(written, original);
}

#[test]
fn unknown_edge_resolution_is_rejected() {
    let altered = SNAPSHOT_JSON.replace("\"delegate\"", "\"guessed\"");

    assert!(serde_json::from_str::<Snapshot>(&altered).is_err());
}

#[test]
fn structural_edge_resolution_is_read() {
    let altered = SNAPSHOT_JSON.replace("\"delegate\"", "\"structural\"");
    let snapshot: Snapshot = serde_json::from_str(&altered).unwrap();

    assert_eq!(snapshot.edges[0].resolution, EdgeResolution::Structural);
}

#[test]
fn outbound_requests_are_read_by_their_protocol() {
    let snapshot: Snapshot = serde_json::from_str(SNAPSHOT_JSON).unwrap();
    let targets: Vec<&RequestTarget> = snapshot
        .outbound_requests
        .iter()
        .map(|request| &request.target)
        .collect();

    assert_eq!(
        targets,
        [
            &RequestTarget::Graphql {
                operation: GraphqlOperation::Query,
                root_fields: vec!["orders".to_owned()],
                nested_fields: vec!["orders.lines".to_owned()],
            },
            &RequestTarget::Http {
                method: "PUT".to_owned(),
                path: "/api/orders/*".to_owned(),
            },
        ]
    );
}

#[test]
fn snapshot_without_outbound_requests_is_still_read() {
    let mut original: serde_json::Value = serde_json::from_str(SNAPSHOT_JSON).unwrap();

    original
        .as_object_mut()
        .unwrap()
        .remove("outbound_requests");

    let snapshot: Snapshot = serde_json::from_value(original).unwrap();

    assert_eq!(snapshot.outbound_requests, Vec::new());
}

#[test]
fn http_request_without_a_path_is_rejected() {
    let altered = SNAPSHOT_JSON.replace(r#", "path": "/api/orders/*""#, "");

    assert!(serde_json::from_str::<Snapshot>(&altered).is_err());
}

#[test]
fn docs_external_calls_and_schema_tables_are_read() {
    let snapshot: Snapshot = serde_json::from_str(SNAPSHOT_JSON).unwrap();
    let doc = snapshot.symbols[0].doc.as_ref().unwrap();

    assert_eq!(doc.summary.as_deref(), Some("使用者的 email。"));
    assert_eq!(doc.params[0].description, None);
    assert_eq!(snapshot.external_calls[0].kind, ExternalCallKind::Cache);
    assert_eq!(snapshot.schema_tables[0].source, SchemaTableSource::EfCore);
    assert!(snapshot.schema_tables[0].columns[0].primary_key);
}

#[test]
fn snapshot_from_an_older_extractor_is_still_read() {
    let mut original: serde_json::Value = serde_json::from_str(SNAPSHOT_JSON).unwrap();
    let fields = original.as_object_mut().unwrap();

    fields.remove("external_calls");
    fields.remove("schema_tables");
    fields["symbols"][0].as_object_mut().unwrap().remove("doc");

    let snapshot: Snapshot = serde_json::from_value(original).unwrap();

    assert_eq!(snapshot.external_calls, Vec::new());
    assert_eq!(snapshot.schema_tables, Vec::new());
    assert_eq!(snapshot.symbols[0].doc, None);
}

#[test]
fn search_engine_external_call_is_read() {
    let altered = SNAPSHOT_JSON.replace("\"kind\": \"cache\"", "\"kind\": \"search\"");
    let snapshot: Snapshot = serde_json::from_str(&altered).unwrap();
    let written = serde_json::to_value(&snapshot.external_calls[0]).unwrap();

    assert_eq!(written["kind"], "search");
}
