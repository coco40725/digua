using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>Dapper.Contrib 的 Get、GetAll、Insert、Update、Delete 換成它實際送出的 SQL，表名和欄位取自 entity 類別。</summary>
public static class DapperContribAccess
{
    private const string ContribType = "Dapper.Contrib.Extensions.SqlMapperExtensions";

    private static readonly Dictionary<string, Func<string, IReadOnlyList<EntityColumn>, string>> StatementsByMethod = new(StringComparer.Ordinal)
    {
        ["Get"] = CreateSelectOne,
        ["GetAsync"] = CreateSelectOne,
        ["GetAll"] = (table, _) => $"SELECT * FROM {table}",
        ["GetAllAsync"] = (table, _) => $"SELECT * FROM {table}",
        ["Insert"] = CreateInsert,
        ["InsertAsync"] = CreateInsert,
        ["Update"] = CreateUpdate,
        ["UpdateAsync"] = CreateUpdate,
        ["Delete"] = (table, columns) => $"DELETE FROM {table}{CreateKeyFilter(columns)}",
        ["DeleteAsync"] = (table, columns) => $"DELETE FROM {table}{CreateKeyFilter(columns)}",
        ["DeleteAll"] = (table, _) => $"DELETE FROM {table}",
        ["DeleteAllAsync"] = (table, _) => $"DELETE FROM {table}",
    };

    public static void CollectInvocation(string ownerId, InvocationExpressionSyntax invocation, IMethodSymbol method, SourceContext context)
    {
        var definition = method.ReducedFrom ?? method;

        if (definition.ContainingType?.ToDisplayString() != ContribType || !StatementsByMethod.TryGetValue(method.Name, out var createStatement))
        {
            return;
        }

        if (method.TypeArguments is not [var typeArgument] || FindEntity(typeArgument) is not { } entity)
        {
            return;
        }

        var sql = createStatement(EntityTableAttributes.GetContribTableName(entity), EntityTableAttributes.ListColumns(entity));
        var evidence = new EvidenceEntry(context.RelativePath, context.LocateLine(invocation));
        var database = DbAccessCollector.FindReceiverKind(invocation.Expression, context) ?? ConnectionKinds.FindEnclosingKind(invocation, context.Model);

        context.Builder.AddDbAccess(new DbAccessEntry(ownerId, sql, DbAccessCollector.ReadConnectionHint(invocation), evidence, Database: database));
    }

    private static INamedTypeSymbol? FindEntity(ITypeSymbol type)
    {
        if (type is IArrayTypeSymbol array)
        {
            return array.ElementType as INamedTypeSymbol;
        }

        var enumerable = type is INamedTypeSymbol { Name: "IEnumerable", TypeArguments.Length: 1 } direct
            ? direct
            : type.AllInterfaces.FirstOrDefault(candidate => candidate is { Name: "IEnumerable", TypeArguments.Length: 1 });

        return (enumerable?.TypeArguments[0] ?? type) as INamedTypeSymbol;
    }

    private static string CreateSelectOne(string table, IReadOnlyList<EntityColumn> columns) => $"SELECT * FROM {table}{CreateKeyFilter(columns)}";

    private static string CreateInsert(string table, IReadOnlyList<EntityColumn> columns)
    {
        var inserted = columns.Where(column => !column.IsComputed && !column.IsGenerated).ToList();
        var names = inserted.Select(column => column.Name);
        var parameters = inserted.Select(column => "@" + column.Property.Name);

        return $"INSERT INTO {table} ({string.Join(", ", names)}) VALUES ({string.Join(", ", parameters)})";
    }

    private static string CreateUpdate(string table, IReadOnlyList<EntityColumn> columns)
    {
        var assignments = columns.Where(column => !column.IsComputed && !column.IsKey).Select(CreateAssignment);

        return $"UPDATE {table} SET {string.Join(", ", assignments)}{CreateKeyFilter(columns)}";
    }

    private static string CreateAssignment(EntityColumn column) => $"{column.Name} = @{column.Property.Name}";

    private static string CreateKeyFilter(IReadOnlyList<EntityColumn> columns)
    {
        var conditions = columns.Where(column => column.IsKey).Select(CreateAssignment).ToList();

        return conditions.Count == 0 ? string.Empty : " WHERE " + string.Join(" AND ", conditions);
    }
}
