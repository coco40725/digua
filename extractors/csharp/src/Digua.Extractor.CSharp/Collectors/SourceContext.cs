using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>走訪一個原始檔需要的東西：語意模型、相對路徑、累積結果的地方、HotChocolate 的根型別、Minimal API 的端點、EF Core 的表名、認入口的規則、HttpClient 的 BaseAddress、搜尋引擎的 DefaultIndex、推算字串值的工具、判斷介面呼叫實際執行哪個成員的索引；ThisType 是走訪繼承來的樣板方法時，this 實際的類別。</summary>
public sealed record SourceContext(SemanticModel Model, string RelativePath, SnapshotBuilder Builder, HotChocolateRoots HotChocolateRoots, MinimalApiRoutes MinimalApiRoutes, EfCoreModel EfCoreModel, IReadOnlyList<IEntrypointRule> EntrypointRules, HttpBaseAddresses HttpBaseAddresses, SearchDefaultIndexes SearchDefaultIndexes, StringValueEvaluator StringValues, SqlTextResolver SqlText, DispatchIndex Dispatch, INamedTypeSymbol? ThisType = null)
{
    public int LocateLine(SyntaxNode node) => node.GetLocation().GetLineSpan().StartLinePosition.Line + 1;
}
