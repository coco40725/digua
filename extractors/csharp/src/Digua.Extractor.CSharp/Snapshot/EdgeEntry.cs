namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>兩個 symbol 之間的一條邊。</summary>
public sealed record EdgeEntry(string From, string To, EdgeKind Kind, EdgeResolution Resolution, EvidenceEntry? Evidence);
