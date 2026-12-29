namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>extractor 輸出的完整快照。</summary>
public sealed record SnapshotDocument(
    int SchemaVersion,
    string Revision,
    ExtractorIdentity Extractor,
    IReadOnlyList<ProjectEntry> Projects,
    IReadOnlyList<SymbolEntry> Symbols,
    IReadOnlyList<TypeDeclarationEntry> TypeDeclarations,
    IReadOnlyList<EdgeEntry> Edges,
    IReadOnlyList<DbAccessEntry> DbAccess,
    IReadOnlyList<UnresolvedEntry> Unresolved,
    IReadOnlyList<OutboundRequestEntry> OutboundRequests,
    IReadOnlyList<ExternalCallEntry> ExternalCalls,
    IReadOnlyList<SchemaTableEntry> SchemaTables,
    IReadOnlyList<GraphqlFieldEntry> GraphqlFields,
    IReadOnlyList<string> DatabaseKinds,
    IReadOnlyList<BoundaryConfigEntry>? BoundaryConfigs,
    IReadOnlyList<DispatchEntry>? Dispatches,
    IReadOnlyList<EntityChangeEntry>? EntityChanges,
    IReadOnlyList<string>? EntitySaves,
    IReadOnlyList<TestCaseEntry>? TestCases);
