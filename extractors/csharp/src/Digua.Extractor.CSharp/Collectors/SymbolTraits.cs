using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>入口規則共用的 symbol 判斷：往上列出基底型別、有沒有掛某個 attribute。</summary>
public static class SymbolTraits
{
    public static IEnumerable<INamedTypeSymbol> EnumerateBaseTypes(INamedTypeSymbol? type)
    {
        for (var current = type?.BaseType; current is not null; current = current.BaseType)
        {
            yield return current;
        }
    }

    public static bool HasAttribute(ISymbol symbol, string attributeName)
    {
        return symbol.GetAttributes().Any(attribute => attribute.AttributeClass?.Name == attributeName);
    }
}
