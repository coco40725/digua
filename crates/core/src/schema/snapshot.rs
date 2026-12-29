use serde::{Deserialize, Serialize};

use crate::schema::{
    BoundaryConfig, ChannelTouch, DbAccess, Dispatch, Edge, EntityChange, ExternalCall,
    ExtractorIdentity, GraphqlField, OutboundRequest, ProjectEntry, SchemaTable, Symbol, TestCase,
    TypeDeclaration, UnresolvedReference,
};

/// extractor 對某一個版本輸出的完整快照。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Snapshot {
    pub schema_version: u32,
    pub revision: String,
    pub extractor: ExtractorIdentity,
    pub projects: Vec<ProjectEntry>,
    pub symbols: Vec<Symbol>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub type_declarations: Vec<TypeDeclaration>,
    pub edges: Vec<Edge>,
    #[serde(default)]
    pub db_access: Vec<DbAccess>,
    pub unresolved: Vec<UnresolvedReference>,
    #[serde(default)]
    pub outbound_requests: Vec<OutboundRequest>,
    #[serde(default)]
    pub external_calls: Vec<ExternalCall>,
    #[serde(default)]
    pub schema_tables: Vec<SchemaTable>,
    #[serde(default)]
    pub graphql_fields: Vec<GraphqlField>,
    #[serde(default)]
    pub database_kinds: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub boundary_configs: Vec<BoundaryConfig>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub dispatches: Vec<Dispatch>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub channel_touches: Vec<ChannelTouch>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub entity_changes: Vec<EntityChange>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub entity_saves: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub test_cases: Vec<TestCase>,
}
