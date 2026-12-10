using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>ADO.NET 連線與 command 的型別名對到資料庫種類，例如 SqlConnection 是 sql-server；介面型別認不出種類。
/// 認不出時看同一個方法裡宣告的連線，只有一種就用它。</summary>
public static class ConnectionKinds
{
    private static readonly Dictionary<string, string> DatabaseKindByTypeName = new(StringComparer.Ordinal)
    {
        ["MySqlConnection"] = "mysql",
        ["MySqlCommand"] = "mysql",
        ["MySqlDataSource"] = "mysql",
        ["NpgsqlConnection"] = "postgresql",
        ["NpgsqlCommand"] = "postgresql",
        ["NpgsqlDataSource"] = "postgresql",
        ["SqlConnection"] = "sql-server",
        ["SqlCommand"] = "sql-server",
        ["SqliteConnection"] = "sqlite",
        ["SqliteCommand"] = "sqlite",
        ["SQLiteConnection"] = "sqlite",
        ["SQLiteCommand"] = "sqlite",
        ["OracleConnection"] = "oracle",
        ["OracleCommand"] = "oracle",
    };

    public static string? FindDatabaseKind(ITypeSymbol? type)
    {
        return type is null ? null : DatabaseKindByTypeName.GetValueOrDefault(type.Name);
    }

    public static string? FindEnclosingKind(SyntaxNode node, SemanticModel model)
    {
        var member = node.Ancestors().FirstOrDefault(IsMemberBody);
        var kinds = member is null
            ? []
            : member.DescendantNodes()
                .Select(child => FindDeclaredType(child, model))
                .Select(FindDatabaseKind)
                .OfType<string>()
                .Distinct(StringComparer.Ordinal)
                .ToList();

        return kinds.Count == 1 ? kinds[0] : null;
    }

    private static bool IsMemberBody(SyntaxNode node)
    {
        return node is BaseMethodDeclarationSyntax or LocalFunctionStatementSyntax or AccessorDeclarationSyntax;
    }

    private static ITypeSymbol? FindDeclaredType(SyntaxNode node, SemanticModel model)
    {
        return node switch
        {
            VariableDeclaratorSyntax declarator => (model.GetDeclaredSymbol(declarator) as ILocalSymbol)?.Type,
            ParameterSyntax parameter => (model.GetDeclaredSymbol(parameter) as IParameterSymbol)?.Type,
            _ => null,
        };
    }
}
