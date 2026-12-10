using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>EF Core 在 DbContextOptionsBuilder 上設定的資料庫種類，例如 UseMySql 記成 mysql。</summary>
public static class DatabaseProviders
{
    private const string OptionsBuilderTypeName = "DbContextOptionsBuilder";

    private static readonly Dictionary<string, string> DatabaseKindByMethod = new(StringComparer.Ordinal)
    {
        ["UseMySql"] = "mysql",
        ["UseMySQL"] = "mysql",
        ["UseNpgsql"] = "postgresql",
        ["UseSqlServer"] = "sql-server",
        ["UseAzureSql"] = "sql-server",
        ["UseSqlite"] = "sqlite",
        ["UseOracle"] = "oracle",
    };

    public static IReadOnlyList<string> Collect(IEnumerable<Compilation> compilations)
    {
        return compilations
            .SelectMany(ListDatabaseKinds)
            .Distinct(StringComparer.Ordinal)
            .Order(StringComparer.Ordinal)
            .ToList();
    }

    private static IEnumerable<string> ListDatabaseKinds(Compilation compilation)
    {
        return compilation.SyntaxTrees.SelectMany(tree => ListTreeDatabaseKinds(tree, compilation.GetSemanticModel(tree)));
    }

    private static IEnumerable<string> ListTreeDatabaseKinds(SyntaxTree tree, SemanticModel model)
    {
        return tree.GetRoot()
            .DescendantNodes()
            .OfType<InvocationExpressionSyntax>()
            .Select(invocation => FindDatabaseKind(invocation, model))
            .OfType<string>();
    }

    private static string? FindDatabaseKind(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var databaseKind = DatabaseKindByMethod.GetValueOrDefault(ResolverLambdas.ReadInvokedName(invocation));

        if (databaseKind is null || invocation.Expression is not MemberAccessExpressionSyntax memberAccess)
        {
            return null;
        }

        return IsOptionsBuilder(model.GetTypeInfo(memberAccess.Expression).Type) ? databaseKind : null;
    }

    private static bool IsOptionsBuilder(ITypeSymbol? receiverType)
    {
        for (var current = receiverType as INamedTypeSymbol; current is not null; current = current.BaseType)
        {
            if (current.Name == OptionsBuilderTypeName)
            {
                return true;
            }
        }

        return false;
    }
}
