using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一個 EF Core entity 從 fluent 設定讀到的東西：欄位名與型別、主鍵、索引、外鍵、在哪個檔定義。</summary>
public sealed class EfCoreEntityMapping(INamedTypeSymbol entity)
{
    private int sourceRank = int.MaxValue;

    public INamedTypeSymbol Entity { get; } = entity;

    public string? SourcePath { get; private set; }

    public bool IsExcludedFromMigrations { get; set; }

    public IReadOnlyList<string>? KeyProperties { get; set; }

    public Dictionary<string, string> ColumnNamesByProperty { get; } = new(StringComparer.Ordinal);

    public Dictionary<string, string> ColumnTypesByProperty { get; } = new(StringComparer.Ordinal);

    public Dictionary<string, bool> RequiredByProperty { get; } = new(StringComparer.Ordinal);

    public List<EfCoreIndex> Indexes { get; } = [];

    public List<EfCoreRelationship> Relationships { get; } = [];

    public void SuggestSourcePath(string relativePath, int rank)
    {
        if (rank < sourceRank)
        {
            sourceRank = rank;
            SourcePath = relativePath;
        }
    }
}
