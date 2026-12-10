using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>resolver lambda：GraphQL.NET 的 Field(...).Resolve(context => ...)，HotChocolate 的 descriptor.Field(...).Resolve(...)、ResolveWith(...)。</summary>
public static class ResolverLambdas
{
    private static readonly HashSet<string> ResolveMethodNames =
    [
        "Resolve", "ResolveAsync", "ResolveScoped", "ResolveScopedAsync", "ResolveStream", "ResolveStreamAsync", "ResolveWith", "Resolver",
    ];

    public static bool IsResolverLambda(SyntaxNode node)
    {
        var invocation = FindResolveInvocation(node);

        return invocation is not null;
    }

    public static InvocationExpressionSyntax? FindResolveInvocation(SyntaxNode node)
    {
        if (node is not LambdaExpressionSyntax { Parent: ArgumentSyntax { Parent: ArgumentListSyntax { Parent: InvocationExpressionSyntax invocation } } })
        {
            return null;
        }

        return ResolveMethodNames.Contains(ReadInvokedName(invocation)) ? invocation : null;
    }

    public static string? FindFieldName(InvocationExpressionSyntax resolveInvocation)
    {
        var receiver = (resolveInvocation.Expression as MemberAccessExpressionSyntax)?.Expression;

        while (receiver is InvocationExpressionSyntax call)
        {
            var fieldName = ReadDeclaredName(call);

            if (fieldName is not null)
            {
                return fieldName;
            }

            receiver = (call.Expression as MemberAccessExpressionSyntax)?.Expression;
        }

        return null;
    }

    public static string ReadInvokedName(InvocationExpressionSyntax invocation)
    {
        return invocation.Expression switch
        {
            MemberAccessExpressionSyntax memberAccess => memberAccess.Name.Identifier.ValueText,
            SimpleNameSyntax simpleName => simpleName.Identifier.ValueText,
            _ => string.Empty,
        };
    }

    private static string? ReadDeclaredName(InvocationExpressionSyntax call)
    {
        var invokedName = ReadInvokedName(call);
        var firstArgument = call.ArgumentList.Arguments.FirstOrDefault()?.Expression;

        if (invokedName == "Name" || invokedName.StartsWith("Field", StringComparison.Ordinal) || invokedName == "Connection")
        {
            return ReadNameArgument(firstArgument);
        }

        return null;
    }

    public static string? ReadNameArgument(ExpressionSyntax? argument)
    {
        return argument switch
        {
            LiteralExpressionSyntax literal => literal.Token.ValueText,
            SimpleLambdaExpressionSyntax { Body: MemberAccessExpressionSyntax memberAccess } => ConvertToCamelCase(memberAccess.Name.Identifier.ValueText),
            _ => null,
        };
    }

    private static string ConvertToCamelCase(string name)
    {
        return name.Length == 0 ? name : char.ToLowerInvariant(name[0]) + name[1..];
    }
}
