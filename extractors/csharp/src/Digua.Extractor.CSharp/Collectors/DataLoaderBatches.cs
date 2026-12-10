using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>HotChocolate／GreenDonut 的 DataLoader：呼叫 LoadAsync，框架會轉去呼叫自己寫的批次方法。</summary>
public static class DataLoaderBatches
{
    private const string GetPrefix = "Get";
    private const string AsyncSuffix = "Async";
    private const string DataLoaderSuffix = "DataLoader";

    private static readonly HashSet<string> LoadMethodNames = new(StringComparer.Ordinal) { "LoadAsync", "LoadRequiredAsync" };
    private static readonly HashSet<string> BatchMethodNames = new(StringComparer.Ordinal) { "LoadBatchAsync", "LoadGroupedBatchAsync", "LoadSingleAsync" };

    public static IEnumerable<IMethodSymbol> FindBatchMethods(InvocationExpressionSyntax invocation, IMethodSymbol method, SemanticModel model)
    {
        if (!LoadMethodNames.Contains(method.Name) || invocation.Expression is not MemberAccessExpressionSyntax memberAccess)
        {
            return [];
        }

        if (model.GetTypeInfo(memberAccess.Expression).Type is not INamedTypeSymbol receiverType)
        {
            return [];
        }

        var overriddenBatches = EnumerateSelfAndBaseTypes(receiverType)
            .SelectMany(type => type.GetMembers().OfType<IMethodSymbol>())
            .Where(member => BatchMethodNames.Contains(member.Name) && !member.DeclaringSyntaxReferences.IsEmpty);

        return overriddenBatches.Concat(FindAttributedLoaders(receiverType, model.Compilation)).ToList();
    }

    private static IEnumerable<IMethodSymbol> FindAttributedLoaders(INamedTypeSymbol receiverType, Compilation compilation)
    {
        var loaderName = receiverType.TypeKind == TypeKind.Interface && receiverType.Name.StartsWith('I') ? receiverType.Name[1..] : receiverType.Name;

        if (!loaderName.EndsWith(DataLoaderSuffix, StringComparison.Ordinal))
        {
            return [];
        }

        return EnumerateSourceTypes(compilation.GlobalNamespace)
            .SelectMany(type => type.GetMembers().OfType<IMethodSymbol>())
            .Where(member => HasDataLoaderAttribute(member) && ComputeLoaderName(member.Name) == loaderName);
    }

    private static bool HasDataLoaderAttribute(IMethodSymbol method)
    {
        return method.GetAttributes().Any(attribute => attribute.AttributeClass?.Name is "DataLoaderAttribute");
    }

    private static string ComputeLoaderName(string methodName)
    {
        var hasGetPrefix = methodName.Length > GetPrefix.Length && methodName.StartsWith(GetPrefix, StringComparison.Ordinal) && char.IsUpper(methodName[GetPrefix.Length]);
        var withoutPrefix = hasGetPrefix ? methodName[GetPrefix.Length..] : methodName;
        var withoutSuffix = withoutPrefix.EndsWith(AsyncSuffix, StringComparison.Ordinal) ? withoutPrefix[..^AsyncSuffix.Length] : withoutPrefix;

        return withoutSuffix + DataLoaderSuffix;
    }

    private static IEnumerable<INamedTypeSymbol> EnumerateSourceTypes(INamespaceSymbol namespaceSymbol)
    {
        foreach (var member in namespaceSymbol.GetMembers())
        {
            var types = member is INamespaceSymbol childNamespace ? EnumerateSourceTypes(childNamespace) : member is INamedTypeSymbol namedType && !namedType.DeclaringSyntaxReferences.IsEmpty ? [namedType] : [];

            foreach (var sourceType in types)
            {
                yield return sourceType;
            }
        }
    }

    private static IEnumerable<INamedTypeSymbol> EnumerateSelfAndBaseTypes(INamedTypeSymbol type)
    {
        for (var current = type; current is not null; current = current.BaseType)
        {
            yield return current;
        }
    }
}
