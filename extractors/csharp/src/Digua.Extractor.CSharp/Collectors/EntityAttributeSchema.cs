using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>不屬於 EF Core 的類別上寫了 [Table]（例如 Dapper.Contrib 的 DbModel）時，用類別的屬性組成那張表的結構。</summary>
public static class EntityAttributeSchema
{
    public static IReadOnlyList<SchemaTableEntry> CollectTables(IEnumerable<Compilation> compilations, string repositoryRoot, IReadOnlyList<SchemaTableEntry> efCoreTables)
    {
        var knownNames = efCoreTables.Select(table => table.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var entities = compilations
            .SelectMany(compilation => ListAnnotatedTypes(compilation, repositoryRoot))
            .DistinctBy(entity => entity.Type.ToDisplayString())
            .OrderBy(entity => entity.SourcePath, StringComparer.Ordinal);

        return entities
            .Select(entity => CreateTable(entity.Type, entity.SourcePath))
            .Where(table => !knownNames.Contains(table.Name))
            .DistinctBy(table => table.Name, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static IEnumerable<(INamedTypeSymbol Type, string SourcePath)> ListAnnotatedTypes(Compilation compilation, string repositoryRoot)
    {
        var trees = compilation.SyntaxTrees.Where(tree => CompilationWalker.IsRepositorySource(repositoryRoot, tree.FilePath));

        foreach (var tree in trees)
        {
            var model = compilation.GetSemanticModel(tree);
            var relativePath = Path.GetRelativePath(repositoryRoot, tree.FilePath).Replace('\\', '/');
            var types = tree.GetRoot().DescendantNodes().OfType<TypeDeclarationSyntax>().Select(declaration => model.GetDeclaredSymbol(declaration)).OfType<INamedTypeSymbol>();

            foreach (var type in types.Where(type => EntityTableAttributes.FindTableName(type) is not null))
            {
                yield return (type, relativePath);
            }
        }
    }

    private static SchemaTableEntry CreateTable(INamedTypeSymbol type, string sourcePath)
    {
        var tableName = EntityTableAttributes.FindTableName(type)!;
        var columns = EntityTableAttributes.ListColumns(type);
        var keyColumns = columns.Where(column => column.IsKey).Select(column => column.Name).ToList();
        var shortTableName = tableName[(tableName.LastIndexOf('.') + 1)..];
        IReadOnlyList<SchemaIndexEntry> indexes = keyColumns.Count == 0 ? [] : [new SchemaIndexEntry($"PK_{shortTableName}", keyColumns, true)];

        return new SchemaTableEntry(tableName, SchemaTableSource.EntityAttribute, sourcePath, columns.Select(CreateColumn).ToList(), indexes, []);
    }

    private static SchemaColumnEntry CreateColumn(EntityColumn column)
    {
        var isNullable = !column.IsKey && EfCoreColumnTypes.IsNullable(column.Property.Type);

        return new SchemaColumnEntry(column.Name, EfCoreColumnTypes.ConvertType(column.Property.Type), isNullable, column.IsKey ? true : null);
    }
}
