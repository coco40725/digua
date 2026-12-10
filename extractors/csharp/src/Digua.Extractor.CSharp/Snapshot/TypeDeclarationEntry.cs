namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個型別宣告在哪個檔案、第幾行，Id 是 cs:組件名:T:型別。</summary>
public sealed record TypeDeclarationEntry(string Id, TypeDeclarationKind Kind, string Name, SourceLocation Location);
