namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>簽章上的一個參數，以及 XML doc 的 param 說明。</summary>
public sealed record DocParameter(string Name, string Type, string? Description);
