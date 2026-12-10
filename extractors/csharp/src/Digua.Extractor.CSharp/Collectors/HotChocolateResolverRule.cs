using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>HotChocolate 的 resolver 方法是 GraphQL 入口，規則見 HotChocolateResolvers。</summary>
public sealed class HotChocolateResolverRule(HotChocolateRoots roots) : IEntrypointRule
{
    public EntrypointEntry? FindEntrypoint(IMethodSymbol method) => HotChocolateResolvers.FindEntrypoint(method, roots);
}
