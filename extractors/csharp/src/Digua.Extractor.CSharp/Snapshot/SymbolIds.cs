using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>跨版本、跨專案都一樣的 symbol id：cs:組件名:DocId。</summary>
public static class SymbolIds
{
    private const string Prefix = "cs:";

    public static string CreateId(ISymbol symbol)
    {
        var definition = NormalizeSymbol(symbol);
        var documentationId = definition.GetDocumentationCommentId() ?? definition.ToDisplayString();

        return $"{Prefix}{definition.ContainingAssembly?.Name}:{documentationId}";
    }

    public static string CreateResolverId(string ownerId, string fieldName) => $"{ownerId}#resolver({fieldName})";

    public static string CreateEndpointId(string ownerId, string route) => $"{ownerId}#endpoint({route})";

    public static string? FindAssemblyName(string id)
    {
        if (!id.StartsWith(Prefix, StringComparison.Ordinal))
        {
            return null;
        }

        var separator = id.IndexOf(':', Prefix.Length);

        return separator < 0 ? null : id[Prefix.Length..separator];
    }

    public static ISymbol NormalizeSymbol(ISymbol symbol)
    {
        if (symbol is not IMethodSymbol method)
        {
            return symbol.OriginalDefinition;
        }

        var definition = (method.ReducedFrom ?? method).OriginalDefinition;

        if (definition.MethodKind is MethodKind.LocalFunction or MethodKind.AnonymousFunction)
        {
            return NormalizeSymbol(definition.ContainingSymbol);
        }

        return definition;
    }
}
