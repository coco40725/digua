#![allow(dead_code, reason = "每個測試檔只用到其中幾個 helper")]

use digua_core::schema::{
    DbAccess, Edge, EdgeKind, EdgeResolution, Entrypoint, EntrypointKind, ExtractorIdentity,
    Snapshot, SourceLocation, Symbol, SymbolKind,
};

#[must_use]
pub fn build_snapshot(symbols: Vec<Symbol>, edges: Vec<Edge>) -> Snapshot {
    Snapshot {
        schema_version: 1,
        revision: "test".to_owned(),
        extractor: ExtractorIdentity {
            id: "test".to_owned(),
            version: "0".to_owned(),
        },
        projects: Vec::new(),
        type_declarations: Vec::new(),
        symbols,
        edges,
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
    }
}

#[must_use]
pub fn build_symbol(id: &str, body_hash: &str) -> Symbol {
    Symbol {
        id: id.to_owned(),
        kind: SymbolKind::Method,
        name: id.to_owned(),
        location: SourceLocation {
            path: "Fixture.cs".to_owned(),
            start_line: 1,
            end_line: 1,
        },
        body_hash: body_hash.to_owned(),
        entrypoint: None,
        doc: None,
    }
}

#[must_use]
pub fn build_entrypoint(id: &str, route: &str) -> Symbol {
    let mut symbol = build_symbol(id, "entry");

    symbol.entrypoint = Some(Entrypoint {
        kind: EntrypointKind::Http,
        route: route.to_owned(),
        registration: None,
    });

    symbol
}

#[must_use]
pub fn build_edge(from: &str, to: &str, kind: EdgeKind) -> Edge {
    Edge {
        from: from.to_owned(),
        to: to.to_owned(),
        kind,
        resolution: EdgeResolution::Exact,
        evidence: None,
    }
}

#[must_use]
pub fn replace_body_hash(symbol: &Symbol, body_hash: &str) -> Symbol {
    Symbol {
        body_hash: body_hash.to_owned(),
        ..symbol.clone()
    }
}

#[must_use]
pub fn build_db_access(from: &str, sql: &str) -> DbAccess {
    DbAccess {
        from: from.to_owned(),
        sql: sql.to_owned(),
        connection_hint: None,
        evidence: None,
        via: None,
        database: None,
        held_by: Vec::new(),
    }
}

#[must_use]
pub fn build_typed_entrypoint(id: &str, route: &str, kind: EntrypointKind) -> Symbol {
    Symbol {
        entrypoint: Some(Entrypoint {
            kind,
            route: route.to_owned(),
            registration: None,
        }),
        ..build_symbol(id, "entry")
    }
}

#[must_use]
pub fn build_constructor(id: &str, body_hash: &str) -> Symbol {
    Symbol {
        kind: SymbolKind::Constructor,
        ..build_symbol(id, body_hash)
    }
}
