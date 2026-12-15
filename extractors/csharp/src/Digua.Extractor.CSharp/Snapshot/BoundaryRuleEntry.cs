namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>測試檔裡的一條邊界規則：名稱是測試類別加方法（資料列的參數附在括號裡），說明取 Because 的文字。</summary>
public sealed record BoundaryRuleEntry(string Name, string? Comment, NamespaceRuleEntry Namespaces);
