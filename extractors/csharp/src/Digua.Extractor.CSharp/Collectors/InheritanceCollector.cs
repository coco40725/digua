using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>收集介面方法到實作、基底方法到覆寫的邊。</summary>
public static class InheritanceCollector
{
    public static void CollectInheritance(INamedTypeSymbol type, SnapshotBuilder builder)
    {
        foreach (var method in type.GetMembers().OfType<IMethodSymbol>().Where(method => !method.IsImplicitlyDeclared))
        {
            AddOverride(method, builder);
        }

        foreach (var interfaceMethod in type.AllInterfaces.SelectMany(interfaceType => interfaceType.GetMembers().OfType<IMethodSymbol>()))
        {
            AddImplementation(type, interfaceMethod, builder);
        }
    }

    private static void AddOverride(IMethodSymbol method, SnapshotBuilder builder)
    {
        if (method.OverriddenMethod is null)
        {
            return;
        }

        var baseId = SymbolIds.CreateId(method.OverriddenMethod);

        builder.AddEdge(new EdgeEntry(baseId, SymbolIds.CreateId(method), EdgeKind.Overrides, EdgeResolution.Exact, null));
    }

    private static void AddImplementation(INamedTypeSymbol type, IMethodSymbol interfaceMethod, SnapshotBuilder builder)
    {
        var implementation = type.FindImplementationForInterfaceMember(interfaceMethod) as IMethodSymbol;

        if (implementation is null || implementation.IsImplicitlyDeclared || !SymbolEqualityComparer.Default.Equals(implementation.ContainingType, type))
        {
            return;
        }

        var interfaceId = SymbolIds.CreateId(interfaceMethod);

        builder.AddEdge(new EdgeEntry(interfaceId, SymbolIds.CreateId(implementation), EdgeKind.Implements, EdgeResolution.Exact, null));
    }
}
