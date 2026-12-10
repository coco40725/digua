namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個外鍵：本表的欄位對到另一張表的欄位。</summary>
public sealed record SchemaForeignKeyEntry(IReadOnlyList<string> Columns, string Table, IReadOnlyList<string> References);
