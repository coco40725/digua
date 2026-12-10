namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>GraphQL schema 裡一個物件型別的欄位，與它回傳的型別名（拆掉清單、non-null）。</summary>
public sealed record GraphqlFieldEntry(string Owner, string Name, string Returns);
