namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個 method、建構子或 resolver，Id 跨版本穩定。</summary>
public sealed record SymbolEntry(
    string Id,
    SymbolKind Kind,
    string Name,
    SourceLocation Location,
    string BodyHash,
    EntrypointEntry? Entrypoint,
    SymbolDoc? Doc);
