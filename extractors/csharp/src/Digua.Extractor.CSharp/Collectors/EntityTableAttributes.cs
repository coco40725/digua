using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>類別上的 [Table] 和屬性上的 [Key]、[ExplicitKey]、[Computed]、[Write(false)]、[Column]、[NotMapped] 怎麼對到表名和欄位。</summary>
public static class EntityTableAttributes
{
    private const string ConventionalKeyName = "Id";

    public static string? FindTableName(INamedTypeSymbol type)
    {
        var attribute = EfCoreSchemaTables.FindAttribute(type, "TableAttribute");
        var tableName = attribute?.ConstructorArguments.FirstOrDefault().Value as string;
        var schemaName = attribute?.NamedArguments.FirstOrDefault(argument => argument.Key == "Schema").Value.Value as string;

        return tableName is null || schemaName is null ? tableName : $"{schemaName}.{tableName}";
    }

    public static string GetContribTableName(INamedTypeSymbol type)
    {
        var typeName = type.TypeKind == TypeKind.Interface && type.Name.StartsWith('I') ? type.Name[1..] : type.Name;

        return FindTableName(type) ?? typeName + "s";
    }

    public static IReadOnlyList<EntityColumn> ListColumns(INamedTypeSymbol type)
    {
        var properties = EfCoreSchemaTables.ListProperties(type).Where(property => EfCoreColumnTypes.IsScalar(property.Type) && !IsWriteDisabled(property)).ToList();
        var annotatedKeys = properties.Where(property => HasAttribute(property, "KeyAttribute")).ToList();
        var explicitKeys = properties.Where(property => HasAttribute(property, "ExplicitKeyAttribute")).ToList();
        var conventionalKey = properties.FirstOrDefault(property => property.Name.Equals(ConventionalKeyName, StringComparison.OrdinalIgnoreCase));
        IReadOnlyList<IPropertySymbol> generatedKeys = annotatedKeys.Count == 0 && explicitKeys.Count == 0 && conventionalKey is not null ? [conventionalKey] : annotatedKeys;

        return properties.Select(property => CreateColumn(property, generatedKeys, explicitKeys)).ToList();
    }

    private static EntityColumn CreateColumn(IPropertySymbol property, IReadOnlyList<IPropertySymbol> generatedKeys, IReadOnlyList<IPropertySymbol> explicitKeys)
    {
        var isGenerated = generatedKeys.Contains(property, SymbolEqualityComparer.Default);
        var isKey = isGenerated || explicitKeys.Contains(property, SymbolEqualityComparer.Default);
        var columnName = EfCoreSchemaTables.FindAttribute(property, "ColumnAttribute")?.ConstructorArguments.FirstOrDefault().Value as string ?? property.Name;

        return new EntityColumn(columnName, property, isKey, isGenerated, HasAttribute(property, "ComputedAttribute"));
    }

    private static bool HasAttribute(IPropertySymbol property, string attributeName) => EfCoreSchemaTables.FindAttribute(property, attributeName) is not null;

    private static bool IsWriteDisabled(IPropertySymbol property)
    {
        return EfCoreSchemaTables.FindAttribute(property, "WriteAttribute")?.ConstructorArguments.FirstOrDefault().Value is false;
    }
}
