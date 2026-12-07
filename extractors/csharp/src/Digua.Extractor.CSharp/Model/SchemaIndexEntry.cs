namespace Digua.Extractor.CSharp.Model;

/// <summary>表上的一個索引。</summary>
public sealed record SchemaIndexEntry(string Name, IReadOnlyList<string> Columns, bool Unique);
