using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>EF Core model 裡每個 entity 的資料表結構，跨所有專案收集；表名規則跟 EfCoreModel 相同。</summary>
public sealed class EfCoreSchema(string repositoryRoot)
{
    private static readonly HashSet<string> ConfigurationNames = ["EntityTypeBuilder", "Entity", "HasKey", "HasIndex", "Property", "HasOne", "HasMany", "ToTable"];

    private const int ConfigurationRank = 0;
    private const int DeclarationRank = 1;
    private const int DbSetRank = 2;

    private readonly Dictionary<string, EfCoreEntityMapping> mappingsByEntity = new(StringComparer.Ordinal);

    public static IReadOnlyList<SchemaTableEntry> CollectTables(IEnumerable<Compilation> compilations, string repositoryRoot, EfCoreModel efCoreModel)
    {
        var schema = new EfCoreSchema(repositoryRoot);

        foreach (var compilation in compilations)
        {
            schema.CollectCompilation(compilation);
        }

        EfCoreConventions.AddRelationships(schema.mappingsByEntity.Values, schema.FindMapping);

        return schema.mappingsByEntity.Values
            .Where(mapping => !mapping.IsExcludedFromMigrations && mapping.SourcePath is not null)
            .Select(mapping => EfCoreSchemaTables.CreateTable(mapping, schema.FindMapping, efCoreModel))
            .OrderBy(table => table.Name, StringComparer.Ordinal)
            .ToList();
    }

    private static string CreateEntityKey(INamedTypeSymbol entity) => entity.OriginalDefinition.WithNullableAnnotation(NullableAnnotation.None).ToDisplayString();

    private EfCoreEntityMapping? FindMapping(INamedTypeSymbol entity) => mappingsByEntity.GetValueOrDefault(CreateEntityKey(entity));

    private EfCoreEntityMapping GetMapping(INamedTypeSymbol entity)
    {
        var key = CreateEntityKey(entity);

        if (mappingsByEntity.TryGetValue(key, out var existing))
        {
            return existing;
        }

        var mapping = new EfCoreEntityMapping(entity.OriginalDefinition);
        var declarationPath = entity.DeclaringSyntaxReferences.Select(reference => reference.SyntaxTree.FilePath).FirstOrDefault(path => CompilationWalker.IsRepositorySource(repositoryRoot, path));

        if (declarationPath is not null)
        {
            mapping.SuggestSourcePath(ToRelativePath(declarationPath), DeclarationRank);
        }

        mappingsByEntity[key] = mapping;

        return mapping;
    }

    private void CollectCompilation(Compilation compilation)
    {
        var trees = compilation.SyntaxTrees.Where(tree => CompilationWalker.IsRepositorySource(repositoryRoot, tree.FilePath));

        foreach (var tree in trees)
        {
            var model = compilation.GetSemanticModel(tree);
            var relativePath = ToRelativePath(tree.FilePath);

            CollectTree(tree.GetRoot(), model, relativePath);
        }
    }

    private void CollectTree(SyntaxNode root, SemanticModel model, string relativePath)
    {
        foreach (var property in root.DescendantNodes().OfType<PropertyDeclarationSyntax>())
        {
            AddDbSetProperty(property, model, relativePath);
        }

        if (!SyntaxNames.HasAnyIdentifier(root, ConfigurationNames))
        {
            return;
        }

        foreach (var invocation in root.DescendantNodes().OfType<InvocationExpressionSyntax>())
        {
            AddInvocation(invocation, model, relativePath);
        }
    }

    private void AddDbSetProperty(PropertyDeclarationSyntax property, SemanticModel model, string relativePath)
    {
        if (model.GetDeclaredSymbol(property) is not IPropertySymbol symbol || !EfCoreModel.IsDbContext(symbol.ContainingType))
        {
            return;
        }

        if (EfCoreModel.FindDbSetEntity(symbol.Type) is { } entity)
        {
            GetMapping(entity).SuggestSourcePath(relativePath, DbSetRank);
        }
    }

    private void AddInvocation(InvocationExpressionSyntax invocation, SemanticModel model, string relativePath)
    {
        var configuredEntity = EfCoreFluentCalls.FindConfiguredEntity(invocation, model);

        if (configuredEntity is null)
        {
            return;
        }

        var mapping = GetMapping(configuredEntity);

        mapping.SuggestSourcePath(relativePath, ConfigurationRank);
        EfCoreFluentCalls.ReadCall(invocation, mapping, GetMapping, model);
    }

    private string ToRelativePath(string filePath) => Path.GetRelativePath(repositoryRoot, filePath).Replace('\\', '/');
}
