namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個測試：所屬的類別或 describe、顯示名稱、標籤、種類和判斷依據；跳過的測試帶原因。</summary>
public sealed record TestCaseEntry(
    string Id,
    IReadOnlyList<string> Groups,
    string Name,
    IReadOnlyList<TestTagEntry> Tags,
    TestLevel Level,
    TestProofEntry? Proof,
    string? Skipped,
    SourceLocation Location);
