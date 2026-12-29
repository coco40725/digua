namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>種類的判斷依據：從測試一路經過哪些成員，最後碰到什麼。</summary>
public sealed record TestProofEntry(IReadOnlyList<string> Steps, string Target);
