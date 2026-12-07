using Digua.Extractor.CSharp.Model;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Graph;

/// <summary>HotChocolate 的 resolver：根型別、型別擴充、[ObjectType] class 裡的 public 方法。</summary>
public static class HotChocolateResolvers
{
    private const string GetPrefix = "Get";
    private const string AsyncSuffix = "Async";

    private static readonly Dictionary<string, string> RootNamesByAttribute = new(StringComparer.Ordinal)
    {
        ["QueryTypeAttribute"] = "Query",
        ["MutationTypeAttribute"] = "Mutation",
        ["SubscriptionTypeAttribute"] = "Subscription",
    };

    public static EntrypointEntry? FindEntrypoint(IMethodSymbol method, HotChocolateRoots roots)
    {
        var isFieldMethod = method.MethodKind == MethodKind.Ordinary
            && method.DeclaredAccessibility == Accessibility.Public
            && !HasAttribute(method, "GraphQLIgnoreAttribute");
        var typeName = isFieldMethod ? FindObjectTypeName(method.ContainingType, roots) : null;

        return typeName is null ? null : new EntrypointEntry(EntrypointKind.Graphql, $"{typeName}.{GetFieldName(method)}");
    }

    private static string? FindObjectTypeName(INamedTypeSymbol type, HotChocolateRoots roots)
    {
        return roots.FindRootName(type)
            ?? type.GetAttributes().Select(attribute => FindDeclaredTypeName(attribute, type, roots)).FirstOrDefault(name => name is not null);
    }

    private static string? FindDeclaredTypeName(AttributeData attribute, INamedTypeSymbol type, HotChocolateRoots roots)
    {
        var attributeClass = attribute.AttributeClass;

        if (attributeClass is null)
        {
            return null;
        }

        if (RootNamesByAttribute.TryGetValue(attributeClass.Name, out var rootName))
        {
            return rootName;
        }

        if (attributeClass.Name is not ("ExtendObjectTypeAttribute" or "ObjectTypeAttribute"))
        {
            return null;
        }

        if (attributeClass.TypeArguments.FirstOrDefault() is INamedTypeSymbol extendedType)
        {
            return GetTypeName(extendedType, roots);
        }

        return attribute.ConstructorArguments.FirstOrDefault().Value switch
        {
            string declaredName => declaredName,
            INamedTypeSymbol declaredType => GetTypeName(declaredType, roots),
            _ => attributeClass.Name == "ObjectTypeAttribute" ? GetTypeName(type, roots) : null,
        };
    }

    private static string GetTypeName(INamedTypeSymbol type, HotChocolateRoots roots)
    {
        return roots.FindRootName(type) ?? FindGraphQlName(type) ?? type.Name;
    }

    private static string GetFieldName(IMethodSymbol method)
    {
        var declaredName = FindGraphQlName(method);

        if (declaredName is not null)
        {
            return declaredName;
        }

        var name = method.Name;
        var hasGetPrefix = name.Length > GetPrefix.Length && name.StartsWith(GetPrefix, StringComparison.Ordinal) && char.IsUpper(name[GetPrefix.Length]);
        var withoutPrefix = hasGetPrefix ? name[GetPrefix.Length..] : name;
        var hasAsyncSuffix = withoutPrefix.Length > AsyncSuffix.Length && withoutPrefix.EndsWith(AsyncSuffix, StringComparison.Ordinal);
        var fieldName = hasAsyncSuffix ? withoutPrefix[..^AsyncSuffix.Length] : withoutPrefix;

        return char.ToLowerInvariant(fieldName[0]) + fieldName[1..];
    }

    private static string? FindGraphQlName(ISymbol symbol)
    {
        var attribute = symbol.GetAttributes().FirstOrDefault(candidate => candidate.AttributeClass?.Name == "GraphQLNameAttribute");

        return attribute?.ConstructorArguments.FirstOrDefault().Value as string;
    }

    private static bool HasAttribute(ISymbol symbol, string attributeName)
    {
        return symbol.GetAttributes().Any(attribute => attribute.AttributeClass?.Name == attributeName);
    }
}
