using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>entity 屬性的 CLR 型別換成好讀的欄位型別，並判斷是不是會對到欄位的純值型別。</summary>
public static class EfCoreColumnTypes
{
    private static readonly Dictionary<SpecialType, string> ColumnTypesBySpecialType = new()
    {
        [SpecialType.System_Boolean] = "bit",
        [SpecialType.System_Byte] = "tinyint",
        [SpecialType.System_Int16] = "smallint",
        [SpecialType.System_Int32] = "int",
        [SpecialType.System_Int64] = "bigint",
        [SpecialType.System_Single] = "real",
        [SpecialType.System_Double] = "float",
        [SpecialType.System_Decimal] = "decimal",
        [SpecialType.System_String] = "varchar",
        [SpecialType.System_Char] = "char(1)",
        [SpecialType.System_DateTime] = "datetime",
    };

    private static readonly Dictionary<string, string> ColumnTypesByTypeName = new(StringComparer.Ordinal)
    {
        ["DateTimeOffset"] = "datetimeoffset",
        ["DateOnly"] = "date",
        ["TimeOnly"] = "time",
        ["TimeSpan"] = "time",
        ["Guid"] = "uuid",
    };

    public static bool IsScalar(ITypeSymbol type)
    {
        return type.IsValueType || type.SpecialType == SpecialType.System_String || IsByteArray(type);
    }

    public static string ConvertType(ITypeSymbol type)
    {
        var underlying = UnwrapNullable(type);

        if (underlying is INamedTypeSymbol { TypeKind: TypeKind.Enum, EnumUnderlyingType: { } enumUnderlying })
        {
            return ConvertType(enumUnderlying);
        }

        if (IsByteArray(underlying))
        {
            return "varbinary";
        }

        return ColumnTypesBySpecialType.GetValueOrDefault(underlying.SpecialType) ?? ColumnTypesByTypeName.GetValueOrDefault(underlying.Name) ?? underlying.Name;
    }

    public static bool IsNullable(ITypeSymbol type)
    {
        if (type.IsValueType)
        {
            return type.OriginalDefinition.SpecialType == SpecialType.System_Nullable_T;
        }

        return type.NullableAnnotation != NullableAnnotation.NotAnnotated;
    }

    private static ITypeSymbol UnwrapNullable(ITypeSymbol type)
    {
        return type is INamedTypeSymbol { OriginalDefinition.SpecialType: SpecialType.System_Nullable_T } nullable ? nullable.TypeArguments[0] : type;
    }

    private static bool IsByteArray(ITypeSymbol type)
    {
        return type is IArrayTypeSymbol { ElementType.SpecialType: SpecialType.System_Byte };
    }
}
