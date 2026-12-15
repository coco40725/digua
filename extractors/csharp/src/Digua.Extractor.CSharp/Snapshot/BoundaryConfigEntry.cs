namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個測試檔裡用同一套工具寫的邊界規則：讀得出方向的規則，和讀不出方向而略過的規則名稱。</summary>
public sealed record BoundaryConfigEntry(string Tool, string Path, BoundaryConfigStatus Status, IReadOnlyList<BoundaryRuleEntry> Rules, IReadOnlyList<string>? SkippedRules);
