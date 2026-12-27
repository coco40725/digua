using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>EF Core 的 entity 對到哪張表：ToTable("x", "schema")、[Table("x", Schema = "schema")]、DbSet 屬性名，跨所有專案收集。</summary>
public sealed class EfCoreModel
{
    private const string DbContextTypeName = "DbContext";
    private const string DbSetTypeName = "DbSet";

    private readonly Dictionary<string, string> tableNamesByEntity = new(StringComparer.Ordinal);
    private readonly Dictionary<string, string?> dbSetIdsByEntity = new(StringComparer.Ordinal);

    public static EfCoreModel Collect(IEnumerable<Compilation> compilations)
    {
        var model = new EfCoreModel();

        foreach (var compilation in compilations)
        {
            model.CollectCompilation(compilation);
        }

        return model;
    }

    public static bool IsDbContext(ITypeSymbol? type)
    {
        for (var current = type; current is not null; current = current.BaseType)
        {
            if (current.Name == DbContextTypeName)
            {
                return true;
            }
        }

        return false;
    }

    public static INamedTypeSymbol? FindDbSetEntity(ITypeSymbol? type)
    {
        return type is INamedTypeSymbol { Name: DbSetTypeName, TypeArguments.Length: 1 } dbSet ? dbSet.TypeArguments[0] as INamedTypeSymbol : null;
    }

    public string GetTableName(INamedTypeSymbol entity)
    {
        var key = entity.OriginalDefinition.ToDisplayString();

        return tableNamesByEntity.TryGetValue(key, out var tableName) ? tableName : FindTableAttribute(entity) ?? entity.Name;
    }

    public string? FindDbSetId(INamedTypeSymbol entity) => dbSetIdsByEntity.GetValueOrDefault(entity.OriginalDefinition.ToDisplayString());

    public bool HasDbSet(INamedTypeSymbol entity) => dbSetIdsByEntity.ContainsKey(entity.OriginalDefinition.ToDisplayString());

    private void CollectCompilation(Compilation compilation)
    {
        foreach (var tree in compilation.SyntaxTrees)
        {
            var model = compilation.GetSemanticModel(tree);
            var root = tree.GetRoot();

            foreach (var property in root.DescendantNodes().OfType<PropertyDeclarationSyntax>())
            {
                AddDbSetProperty(property, model);
            }

            foreach (var invocation in root.DescendantNodes().OfType<InvocationExpressionSyntax>().Where(IsToTableCall))
            {
                AddToTableCall(invocation, model);
            }
        }
    }

    private void AddDbSetProperty(PropertyDeclarationSyntax property, SemanticModel model)
    {
        if (model.GetDeclaredSymbol(property) is not IPropertySymbol symbol || !IsDbContext(symbol.ContainingType))
        {
            return;
        }

        if (FindDbSetEntity(symbol.Type) is not { } entity)
        {
            return;
        }

        AddDbSetId(entity.OriginalDefinition.ToDisplayString(), SymbolIds.CreateId(symbol));

        if (FindTableAttribute(entity) is null)
        {
            tableNamesByEntity.TryAdd(entity.OriginalDefinition.ToDisplayString(), symbol.Name);
        }
    }

    private void AddDbSetId(string entityKey, string dbSetId)
    {
        dbSetIdsByEntity[entityKey] = dbSetIdsByEntity.TryGetValue(entityKey, out var known) && known != dbSetId ? null : dbSetId;
    }

    private void AddToTableCall(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var receiver = (invocation.Expression as MemberAccessExpressionSyntax)?.Expression;
        var builderType = receiver is null ? null : model.GetTypeInfo(receiver).Type as INamedTypeSymbol;
        var entity = builderType is { TypeArguments.Length: 1 } ? builderType.TypeArguments[0] as INamedTypeSymbol : null;
        var tableName = ReadQualifiedName(invocation, model);

        if (entity is not null && tableName is not null)
        {
            tableNamesByEntity[entity.OriginalDefinition.ToDisplayString()] = tableName;
        }
    }

    private static string? ReadQualifiedName(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var arguments = invocation.ArgumentList.Arguments;
        var tableName = model.GetConstantValue(arguments[0].Expression).Value as string;
        var schemaName = arguments.Count > 1 ? model.GetConstantValue(arguments[1].Expression).Value as string : null;

        return QualifyName(tableName, schemaName);
    }

    private static string? QualifyName(string? tableName, string? schemaName)
    {
        return tableName is null || schemaName is null ? tableName : $"{schemaName}.{tableName}";
    }

    private static bool IsToTableCall(InvocationExpressionSyntax invocation)
    {
        return invocation.ArgumentList.Arguments.Count >= 1 && ResolverLambdas.ReadInvokedName(invocation) == "ToTable";
    }

    private static string? FindTableAttribute(INamedTypeSymbol entity)
    {
        var attribute = entity.GetAttributes().FirstOrDefault(candidate => candidate.AttributeClass?.Name == "TableAttribute");

        var tableName = attribute?.ConstructorArguments.FirstOrDefault().Value as string;
        var schemaName = attribute?.NamedArguments.FirstOrDefault(argument => argument.Key == "Schema").Value.Value as string;

        return QualifyName(tableName, schemaName);
    }
}
