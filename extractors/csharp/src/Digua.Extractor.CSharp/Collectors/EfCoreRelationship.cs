using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>HasForeignKey 設定的一個外鍵：dependent 的哪些屬性對到哪個 principal entity。</summary>
public sealed record EfCoreRelationship(INamedTypeSymbol Dependent, IReadOnlyList<string> Properties, INamedTypeSymbol Principal);
