using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把 C# 型別對到 HotChocolate schema 裡的型別名：拆掉 Task、清單、nullable、NonNullType，認得 code-first 型別的執行期型別。</summary>
public sealed class GraphqlTypeNamer
{
    private const int MaxUnwrapDepth = 8;

    private static readonly HashSet<string> WrapperTypeNames = new(StringComparer.Ordinal) { "Task", "ValueTask", "NonNullType", "ListType", "ObjectType" };

    private static readonly HashSet<string> SchemaTypeBaseNames = new(StringComparer.Ordinal)
    {
        "ObjectType", "ObjectTypeExtension", "EnumType", "ScalarType", "InterfaceType", "UnionType", "InputObjectType",
    };

    private readonly HotChocolateRoots roots;
    private readonly Compilation compilation;
    private readonly Dictionary<ITypeSymbol, string> namesByRuntimeType;

    public GraphqlTypeNamer(HotChocolateRoots roots, Compilation compilation, Dictionary<ITypeSymbol, string> namesByRuntimeType)
    {
        this.roots = roots;
        this.compilation = compilation;
        this.namesByRuntimeType = namesByRuntimeType;
    }

    public static ITypeSymbol Unwrap(ITypeSymbol type)
    {
        var current = type;

        for (var depth = 0; depth < MaxUnwrapDepth; depth++)
        {
            var inner = FindInnerType(current);

            if (inner is null)
            {
                return current;
            }

            current = inner;
        }

        return current;
    }

    public static bool IsSchemaTypeClass(INamedTypeSymbol type)
    {
        for (var current = type.BaseType; current is not null; current = current.BaseType)
        {
            if (SchemaTypeBaseNames.Contains(current.Name))
            {
                return true;
            }
        }

        return false;
    }

    public string GetGraphqlName(ITypeSymbol type)
    {
        var unwrapped = Unwrap(type);

        if (unwrapped is not INamedTypeSymbol named)
        {
            return unwrapped.Name;
        }

        if (namesByRuntimeType.TryGetValue(named.OriginalDefinition, out var runtimeName))
        {
            return runtimeName;
        }

        if (IsSchemaTypeClass(named))
        {
            return HotChocolateResolvers.FindCodeFirstTypeName(named, roots, compilation) ?? GraphTypeNames.RemoveTypeSuffix(named.Name);
        }

        return HotChocolateResolvers.GetTypeName(named, roots);
    }

    private static ITypeSymbol? FindInnerType(ITypeSymbol type)
    {
        if (type is IArrayTypeSymbol array)
        {
            return array.ElementType;
        }

        if (type is not INamedTypeSymbol { IsGenericType: true } named)
        {
            return null;
        }

        var isWrapper = named.OriginalDefinition.SpecialType == SpecialType.System_Nullable_T || WrapperTypeNames.Contains(named.Name);

        return isWrapper ? named.TypeArguments[0] : FindEnumerableElement(named);
    }

    private static ITypeSymbol? FindEnumerableElement(INamedTypeSymbol type)
    {
        var enumerable = type.AllInterfaces
            .Prepend(type)
            .FirstOrDefault(candidate => candidate.OriginalDefinition.SpecialType == SpecialType.System_Collections_Generic_IEnumerable_T);

        return enumerable?.TypeArguments[0];
    }
}
