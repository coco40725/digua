namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個專案有沒有分析到；略過時附原因。References 是編譯時參考到的 repo 內專案組件名，沒有時不寫。</summary>
public sealed record ProjectEntry(string Path, string? Assembly, ProjectStatus Status, string? Reason, IReadOnlyList<string>? References);
