using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把一個 entity 的設定組成資料表結構：欄位、主鍵、索引、外鍵。</summary>
public static class EfCoreSchemaTables
{
    public static SchemaTableEntry CreateTable(EfCoreEntityMapping mapping, Func<INamedTypeSymbol, EfCoreEntityMapping?> findMapping, EfCoreModel efCoreModel)
    {
        var tableName = efCoreModel.GetTableName(mapping.Entity);
        var properties = ListMappedProperties(mapping.Entity);
        var keyProperties = FindKeyProperties(mapping, properties);
        var columns = properties.Select(property => CreateColumn(property, mapping, keyProperties)).ToList();
        var indexes = ListIndexes(mapping, tableName, keyProperties);
        var foreignKeys = mapping.Relationships.Select(relationship => CreateForeignKey(relationship, mapping, findMapping, efCoreModel)).ToList();

        return new SchemaTableEntry(tableName, SchemaTableSource.EfCore, mapping.SourcePath!, columns, indexes, foreignKeys);
    }

    public static IReadOnlyList<IPropertySymbol> ListMappedProperties(INamedTypeSymbol entity)
    {
        return ListProperties(entity).Where(property => EfCoreColumnTypes.IsScalar(property.Type)).ToList();
    }

    public static IEnumerable<IPropertySymbol> ListProperties(INamedTypeSymbol entity)
    {
        var lineage = new List<INamedTypeSymbol>();

        for (var current = entity; current is not null && current.SpecialType != SpecialType.System_Object; current = current.BaseType)
        {
            lineage.Insert(0, current);
        }

        return lineage
            .SelectMany(type => type.GetMembers().OfType<IPropertySymbol>())
            .Where(property => !property.IsStatic && !property.IsIndexer && property.DeclaredAccessibility == Accessibility.Public && property.SetMethod is not null)
            .Where(property => FindAttribute(property, "NotMappedAttribute") is null)
            .DistinctBy(property => property.Name, StringComparer.Ordinal);
    }

    public static IReadOnlyList<string> FindKeyProperties(EfCoreEntityMapping mapping, IReadOnlyList<IPropertySymbol> properties)
    {
        if (mapping.KeyProperties is { Count: > 0 } configuredKeys)
        {
            return configuredKeys;
        }

        var annotatedKeys = properties.Where(property => FindAttribute(property, "KeyAttribute") is not null).Select(property => property.Name).ToList();
        var conventionalKey = properties.FirstOrDefault(property => IsConventionalKey(property.Name, mapping.Entity.Name));

        if (annotatedKeys.Count > 0)
        {
            return annotatedKeys;
        }

        return conventionalKey is null ? [] : [conventionalKey.Name];
    }

    public static string GetColumnName(EfCoreEntityMapping mapping, IPropertySymbol property)
    {
        var columnAttribute = FindAttribute(property, "ColumnAttribute");
        var annotatedName = columnAttribute?.ConstructorArguments.FirstOrDefault().Value as string;

        return mapping.ColumnNamesByProperty.GetValueOrDefault(property.Name) ?? annotatedName ?? property.Name;
    }

    public static AttributeData? FindAttribute(ISymbol symbol, string attributeName)
    {
        return symbol.GetAttributes().FirstOrDefault(attribute => attribute.AttributeClass?.Name == attributeName);
    }

    private static SchemaColumnEntry CreateColumn(IPropertySymbol property, EfCoreEntityMapping mapping, IReadOnlyList<string> keyProperties)
    {
        var isKey = keyProperties.Contains(property.Name, StringComparer.Ordinal);
        var typeName = mapping.ColumnTypesByProperty.GetValueOrDefault(property.Name) ?? ReadAnnotatedType(property) ?? EfCoreColumnTypes.ConvertType(property.Type);
        var isRequired = mapping.RequiredByProperty.TryGetValue(property.Name, out var configuredRequired) ? configuredRequired : FindAttribute(property, "RequiredAttribute") is not null;
        var isNullable = !isKey && !isRequired && EfCoreColumnTypes.IsNullable(property.Type);

        return new SchemaColumnEntry(GetColumnName(mapping, property), typeName, isNullable, isKey ? true : null);
    }

    private static string? ReadAnnotatedType(IPropertySymbol property)
    {
        var columnAttribute = FindAttribute(property, "ColumnAttribute");
        var typeArgument = columnAttribute?.NamedArguments.FirstOrDefault(argument => argument.Key == "TypeName");

        return typeArgument?.Value.Value as string;
    }

    private static List<SchemaIndexEntry> ListIndexes(EfCoreEntityMapping mapping, string tableName, IReadOnlyList<string> keyProperties)
    {
        var shortTableName = tableName[(tableName.LastIndexOf('.') + 1)..];
        var indexes = new List<SchemaIndexEntry>();

        if (keyProperties.Count > 0)
        {
            indexes.Add(new SchemaIndexEntry($"PK_{shortTableName}", MapColumns(mapping, keyProperties), true));
        }

        foreach (var index in mapping.Indexes.Where(index => index.Properties.Count > 0))
        {
            var indexName = index.Name ?? $"IX_{shortTableName}_{string.Join("_", index.Properties)}";

            indexes.Add(new SchemaIndexEntry(indexName, MapColumns(mapping, index.Properties), index.Unique));
        }

        return indexes;
    }

    private static SchemaForeignKeyEntry CreateForeignKey(EfCoreRelationship relationship, EfCoreEntityMapping mapping, Func<INamedTypeSymbol, EfCoreEntityMapping?> findMapping, EfCoreModel efCoreModel)
    {
        var principalMapping = findMapping(relationship.Principal) ?? new EfCoreEntityMapping(relationship.Principal);
        var principalProperties = ListMappedProperties(relationship.Principal);
        var principalKeys = FindKeyProperties(principalMapping, principalProperties);

        return new SchemaForeignKeyEntry(MapColumns(mapping, relationship.Properties), efCoreModel.GetTableName(relationship.Principal), MapColumns(principalMapping, principalKeys));
    }

    private static IReadOnlyList<string> MapColumns(EfCoreEntityMapping mapping, IReadOnlyList<string> propertyNames)
    {
        var propertiesByName = ListProperties(mapping.Entity).ToDictionary(property => property.Name, StringComparer.Ordinal);

        return propertyNames.Select(propertyName => propertiesByName.TryGetValue(propertyName, out var property) ? GetColumnName(mapping, property) : propertyName).ToList();
    }

    private static bool IsConventionalKey(string propertyName, string entityName)
    {
        return propertyName.Equals("Id", StringComparison.OrdinalIgnoreCase) || propertyName.Equals($"{entityName}Id", StringComparison.OrdinalIgnoreCase);
    }
}
