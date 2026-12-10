namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>表的一個欄位；PrimaryKey 只在是主鍵時寫出。</summary>
public sealed record SchemaColumnEntry(string Name, string Type, bool Nullable, bool? PrimaryKey);
