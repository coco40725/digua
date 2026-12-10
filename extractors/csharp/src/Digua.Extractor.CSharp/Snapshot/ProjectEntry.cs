namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個專案有沒有分析到；略過時附原因。</summary>
public sealed record ProjectEntry(string Path, string? Assembly, ProjectStatus Status, string? Reason);
