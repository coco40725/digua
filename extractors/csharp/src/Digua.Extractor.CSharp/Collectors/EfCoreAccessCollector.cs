using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>EF Core 的讀寫換成等價的 SQL：讀 DbSet 是 SELECT，Add／Update／Remove／ExecuteUpdate／ExecuteDelete 是寫入。</summary>
public static class EfCoreAccessCollector
{
    private static readonly Dictionary<string, string> StatementsByWriteMethod = new(StringComparer.Ordinal)
    {
        ["Add"] = "INSERT INTO {0} (entity) VALUES (1)",
        ["AddAsync"] = "INSERT INTO {0} (entity) VALUES (1)",
        ["AddRange"] = "INSERT INTO {0} (entity) VALUES (1)",
        ["AddRangeAsync"] = "INSERT INTO {0} (entity) VALUES (1)",
        ["Attach"] = "INSERT INTO {0} (entity) VALUES (1)",
        ["Update"] = "UPDATE {0} SET entity = 1",
        ["UpdateRange"] = "UPDATE {0} SET entity = 1",
        ["ExecuteUpdate"] = "UPDATE {0} SET entity = 1",
        ["ExecuteUpdateAsync"] = "UPDATE {0} SET entity = 1",
        ["Remove"] = "DELETE FROM {0}",
        ["RemoveRange"] = "DELETE FROM {0}",
        ["ExecuteDelete"] = "DELETE FROM {0}",
        ["ExecuteDeleteAsync"] = "DELETE FROM {0}",
    };

    private const string SelectStatement = "SELECT * FROM {0}";

    public static void CollectMemberAccess(string ownerId, MemberAccessExpressionSyntax memberAccess, SourceContext context)
    {
        if (context.Model.GetSymbolInfo(memberAccess).Symbol is not IPropertySymbol property || !EfCoreModel.IsDbContext(property.ContainingType))
        {
            return;
        }

        if (EfCoreModel.FindDbSetEntity(property.Type) is { } entity)
        {
            AddAccess(ownerId, SelectStatement, entity, property.ContainingType, memberAccess, context, SymbolIds.CreateId(property));
        }
    }

    public static void CollectInvocation(string ownerId, InvocationExpressionSyntax invocation, IMethodSymbol method, SourceContext context)
    {
        var definition = method.ReducedFrom ?? method;

        if (definition.Name == "Set" && method.TypeArguments.Length == 1 && EfCoreModel.IsDbContext(method.ContainingType))
        {
            AddAccess(ownerId, SelectStatement, method.TypeArguments[0] as INamedTypeSymbol, method.ContainingType, invocation, context);

            return;
        }

        if (StatementsByWriteMethod.TryGetValue(definition.Name, out var statement))
        {
            AddAccess(ownerId, statement, FindWrittenEntity(invocation, method, context), null, invocation, context);
        }
    }

    private static INamedTypeSymbol? FindWrittenEntity(InvocationExpressionSyntax invocation, IMethodSymbol method, SourceContext context)
    {
        var receiver = (invocation.Expression as MemberAccessExpressionSyntax)?.Expression;
        var receiverType = receiver is null ? null : context.Model.GetTypeInfo(receiver).Type;

        if (EfCoreModel.FindDbSetEntity(receiverType) is { } dbSetEntity)
        {
            return dbSetEntity;
        }

        if (EfCoreModel.IsDbContext(receiverType) && invocation.ArgumentList.Arguments.Count > 0)
        {
            return context.Model.GetTypeInfo(invocation.ArgumentList.Arguments[0].Expression).Type as INamedTypeSymbol;
        }

        var isQueryExecution = method.Name.StartsWith("Execute", StringComparison.Ordinal);

        return isQueryExecution ? FindQueryElementType(receiverType) : null;
    }

    private static INamedTypeSymbol? FindQueryElementType(ITypeSymbol? queryType)
    {
        var queryInterface = queryType is INamedTypeSymbol { Name: "IQueryable" or "IEnumerable" or "DbSet", TypeArguments.Length: 1 } namedQuery
            ? namedQuery
            : queryType?.AllInterfaces.FirstOrDefault(candidate => candidate.Name is "IQueryable" or "IEnumerable" && candidate.TypeArguments.Length == 1);

        return queryInterface?.TypeArguments[0] as INamedTypeSymbol;
    }

    private static void AddAccess(string ownerId, string statement, INamedTypeSymbol? entity, INamedTypeSymbol? contextType, SyntaxNode node, SourceContext context, string? dbSetId = null)
    {
        if (entity is null)
        {
            return;
        }

        var tableName = context.EfCoreModel.GetTableName(entity);
        var evidence = new EvidenceEntry(context.RelativePath, context.LocateLine(node));
        var connectionHint = contextType is null ? "ef-core" : $"ef-core:{contextType.Name}";
        var sql = string.Format(System.Globalization.CultureInfo.InvariantCulture, statement, tableName);

        context.Builder.AddDbAccess(new DbAccessEntry(ownerId, sql, connectionHint, evidence, dbSetId ?? context.EfCoreModel.FindDbSetId(entity)));
    }
}
