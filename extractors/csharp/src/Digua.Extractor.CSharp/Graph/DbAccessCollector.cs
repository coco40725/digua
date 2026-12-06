using Digua.Extractor.CSharp.Model;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Graph;

/// <summary>找出送 SQL 給資料庫的地方：Dapper、Command 建構子、CommandText。</summary>
public static class DbAccessCollector
{
    private const string DapperType = "Dapper.SqlMapper";
    private const int DetailLength = 120;
    private static readonly HashSet<string> CommandTextParameterNames = ["cmdText", "commandText", "sql"];

    public static void CollectInvocation(string ownerId, InvocationExpressionSyntax invocation, IMethodSymbol method, SourceContext context)
    {
        var definition = method.ReducedFrom ?? method;

        if (definition.ContainingType?.ToDisplayString() != DapperType)
        {
            return;
        }

        var operation = context.Model.GetOperation(invocation) as IInvocationOperation;
        var sqlArgument = operation?.Arguments.FirstOrDefault(argument => argument.Parameter?.Name == "sql");

        if (sqlArgument?.Value.Syntax is ExpressionSyntax sqlExpression)
        {
            AddAccess(ownerId, sqlExpression, ReadConnectionHint(invocation), context);
        }
    }

    public static void CollectCreation(string ownerId, BaseObjectCreationExpressionSyntax creation, SourceContext context)
    {
        if (context.Model.GetOperation(creation) is not IObjectCreationOperation operation || !IsCommandType(operation.Type))
        {
            return;
        }

        var sqlArgument = operation.Arguments.FirstOrDefault(argument => CommandTextParameterNames.Contains(argument.Parameter?.Name ?? string.Empty));

        if (sqlArgument?.Value.Syntax is ExpressionSyntax sqlExpression)
        {
            AddAccess(ownerId, sqlExpression, null, context);
        }
    }

    public static void CollectAssignment(string ownerId, AssignmentExpressionSyntax assignment, SourceContext context)
    {
        if (context.Model.GetSymbolInfo(assignment.Left).Symbol is not IPropertySymbol { Name: "CommandText" } property || !IsCommandType(property.ContainingType))
        {
            return;
        }

        AddAccess(ownerId, assignment.Right, null, context);
    }

    private static bool IsCommandType(ITypeSymbol? type)
    {
        for (var current = type; current is not null; current = current.BaseType)
        {
            if (current.Name.EndsWith("Command", StringComparison.Ordinal) || current.Name == "CommandDefinition")
            {
                return true;
            }
        }

        return false;
    }

    private static void AddAccess(string ownerId, ExpressionSyntax sqlExpression, string? connectionHint, SourceContext context)
    {
        var evidence = new EvidenceEntry(context.RelativePath, context.LocateLine(sqlExpression));
        var sql = SqlTextResolver.ResolveText(sqlExpression, context.Model);

        if (sql is not null)
        {
            context.Buffer.AddDbAccess(new DbAccessEntry(ownerId, sql, connectionHint, evidence));

            return;
        }

        var detail = sqlExpression.ToString();

        context.Buffer.AddUnresolved(new UnresolvedEntry(ownerId, UnresolvedReason.DynamicSql, detail.Length > DetailLength ? detail[..DetailLength] : detail, evidence));
    }

    private static string? ReadConnectionHint(InvocationExpressionSyntax invocation)
    {
        if (invocation.Expression is not MemberAccessExpressionSyntax memberAccess)
        {
            return null;
        }

        return memberAccess.Expression switch
        {
            IdentifierNameSyntax identifier => identifier.Identifier.ValueText,
            MemberAccessExpressionSyntax nested => nested.Name.Identifier.ValueText,
            _ => null,
        };
    }
}
