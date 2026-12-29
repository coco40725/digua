use crate::schema::{ExtractorIdentity, Snapshot};

#[must_use]
pub fn merge_snapshots(revision: &str, snapshots: Vec<Snapshot>) -> Snapshot {
    let identities: Vec<&ExtractorIdentity> = snapshots
        .iter()
        .map(|snapshot| &snapshot.extractor)
        .collect();
    let extractor = ExtractorIdentity {
        id: compose_identity_part(&identities, |identity| &identity.id),
        version: compose_identity_part(&identities, |identity| &identity.version),
    };
    let mut merged = Snapshot {
        schema_version: 1,
        revision: revision.to_owned(),
        extractor,
        projects: Vec::new(),
        type_declarations: Vec::new(),
        symbols: Vec::new(),
        edges: Vec::new(),
        db_access: Vec::new(),
        unresolved: Vec::new(),
        outbound_requests: Vec::new(),
        external_calls: Vec::new(),
        schema_tables: Vec::new(),
        graphql_fields: Vec::new(),
        database_kinds: Vec::new(),
        boundary_configs: Vec::new(),
        dispatches: Vec::new(),
        channel_touches: Vec::new(),
        entity_changes: Vec::new(),
        entity_saves: Vec::new(),
        test_cases: Vec::new(),
    };

    for mut snapshot in snapshots {
        extend_entity_changes(&mut merged, &mut snapshot);
        extend_snapshot(&mut merged, snapshot);
    }

    merged
}

fn compose_identity_part(
    identities: &[&ExtractorIdentity],
    read_part: impl Fn(&ExtractorIdentity) -> &String,
) -> String {
    let parts: Vec<&str> = identities
        .iter()
        .map(|identity| read_part(identity).as_str())
        .collect();

    parts.join("+")
}

fn extend_snapshot(merged: &mut Snapshot, snapshot: Snapshot) {
    merged.projects.extend(snapshot.projects);
    merged.symbols.extend(snapshot.symbols);
    merged.type_declarations.extend(snapshot.type_declarations);
    merged.edges.extend(snapshot.edges);
    merged.db_access.extend(snapshot.db_access);
    merged.unresolved.extend(snapshot.unresolved);
    merged.outbound_requests.extend(snapshot.outbound_requests);
    merged.external_calls.extend(snapshot.external_calls);
    merged.schema_tables.extend(snapshot.schema_tables);
    merged.graphql_fields.extend(snapshot.graphql_fields);
    merged.database_kinds.extend(snapshot.database_kinds);
    merged.boundary_configs.extend(snapshot.boundary_configs);
    merged.dispatches.extend(snapshot.dispatches);
    merged.channel_touches.extend(snapshot.channel_touches);
    merged.test_cases.extend(snapshot.test_cases);
}

fn extend_entity_changes(merged: &mut Snapshot, changing_snapshot: &mut Snapshot) {
    merged
        .entity_changes
        .append(&mut changing_snapshot.entity_changes);
    merged
        .entity_saves
        .append(&mut changing_snapshot.entity_saves);
}
