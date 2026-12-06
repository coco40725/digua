use digua_core::schema::{EdgeResolution, EntrypointKind, ProjectStatus, Snapshot};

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
      "entrypoint": { "kind": "graphql", "route": "UserType.email" }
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
  ]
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
