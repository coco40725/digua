namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>回傳型別，以及 XML doc 的 returns 說明。</summary>
public sealed record DocReturn(string Type, string? Description);
