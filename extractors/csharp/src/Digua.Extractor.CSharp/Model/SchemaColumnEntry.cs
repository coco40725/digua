namespace Digua.Extractor.CSharp.Model;

/// <summary>表的一個欄位；PrimaryKey 只在是主鍵時寫出。</summary>
public sealed record SchemaColumnEntry(string Name, string Type, bool Nullable, bool? PrimaryKey);
