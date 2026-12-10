namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>追不下去的地方：從哪個 symbol、為什麼。</summary>
public sealed record UnresolvedEntry(string From, UnresolvedReason Reason, string? Detail, EvidenceEntry? Evidence);
