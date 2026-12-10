namespace Digua.Extractor.CSharp.Collectors;

/// <summary>HasIndex 設定的一個索引，欄位用屬性名記。</summary>
public sealed record EfCoreIndex(IReadOnlyList<string> Properties, bool Unique, string? Name);
