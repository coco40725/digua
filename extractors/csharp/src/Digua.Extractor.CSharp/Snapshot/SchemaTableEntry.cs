namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一張表的結構：欄位、索引、外鍵，以及定義它的檔案。</summary>
public sealed record SchemaTableEntry(
    string Name,
    SchemaTableSource Source,
    string SourcePath,
    IReadOnlyList<SchemaColumnEntry> Columns,
    IReadOnlyList<SchemaIndexEntry> Indexes,
    IReadOnlyList<SchemaForeignKeyEntry> ForeignKeys);
