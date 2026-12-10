using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>沒寫 HasForeignKey 的外鍵照 EF Core 慣例補上：導覽屬性名或對方型別名，接上對方的主鍵屬性名。</summary>
public static class EfCoreConventions
{
    public static void AddRelationships(IReadOnlyCollection<EfCoreEntityMapping> mappings, Func<INamedTypeSymbol, EfCoreEntityMapping?> findMapping)
    {
        foreach (var mapping in mappings)
        {
            var navigations = EfCoreSchemaTables.ListProperties(mapping.Entity).Where(property => !EfCoreColumnTypes.IsScalar(property.Type)).ToList();

            foreach (var navigation in navigations)
            {
                AddNavigation(mapping, navigation, findMapping);
            }
        }
    }

    private static void AddNavigation(EfCoreEntityMapping mapping, IPropertySymbol navigation, Func<INamedTypeSymbol, EfCoreEntityMapping?> findMapping)
    {
        if (navigation.Type is INamedTypeSymbol referenced && findMapping(referenced) is { } principalMapping)
        {
            var principalKey = FindPrincipalKey(principalMapping);
            var foreignKeyNames = new[] { ReadForeignKeyAttribute(navigation), navigation.Name + principalKey, referenced.Name + principalKey };

            AddRelationship(mapping, referenced, foreignKeyNames);

            return;
        }

        var element = FindCollectionElement(navigation.Type);
        var dependentMapping = element is null ? null : findMapping(element);

        if (dependentMapping is not null)
        {
            AddRelationship(dependentMapping, mapping.Entity, [mapping.Entity.Name + FindPrincipalKey(mapping)]);
        }
    }

    private static void AddRelationship(EfCoreEntityMapping dependentMapping, INamedTypeSymbol principal, IEnumerable<string?> candidateNames)
    {
        var alreadyRelated = dependentMapping.Relationships.Any(relationship => SymbolEqualityComparer.Default.Equals(relationship.Principal.OriginalDefinition, principal.OriginalDefinition));
        var scalarNames = EfCoreSchemaTables.ListMappedProperties(dependentMapping.Entity).Select(property => property.Name).ToHashSet(StringComparer.Ordinal);
        var foreignKeyName = candidateNames.FirstOrDefault(candidateName => candidateName is not null && scalarNames.Contains(candidateName));

        if (!alreadyRelated && foreignKeyName is not null)
        {
            dependentMapping.Relationships.Add(new EfCoreRelationship(dependentMapping.Entity, [foreignKeyName], principal));
        }
    }

    private static string FindPrincipalKey(EfCoreEntityMapping principalMapping)
    {
        var properties = EfCoreSchemaTables.ListMappedProperties(principalMapping.Entity);

        return EfCoreSchemaTables.FindKeyProperties(principalMapping, properties).FirstOrDefault() ?? "Id";
    }

    private static string? ReadForeignKeyAttribute(IPropertySymbol navigation)
    {
        return EfCoreSchemaTables.FindAttribute(navigation, "ForeignKeyAttribute")?.ConstructorArguments.FirstOrDefault().Value as string;
    }

    private static INamedTypeSymbol? FindCollectionElement(ITypeSymbol type)
    {
        var enumerable = type is INamedTypeSymbol { Name: "IEnumerable", TypeArguments.Length: 1 } direct
            ? direct
            : type.AllInterfaces.FirstOrDefault(candidate => candidate.Name == "IEnumerable" && candidate.TypeArguments.Length == 1);

        return enumerable?.TypeArguments[0] as INamedTypeSymbol;
    }
}
