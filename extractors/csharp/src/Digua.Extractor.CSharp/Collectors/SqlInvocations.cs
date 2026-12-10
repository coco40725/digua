using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>方法呼叫回傳的 SQL：repo 裡只有一個 return 的方法、string.Join、StringBuilder 的 ToString、回傳值以接收者開頭的字串擴充方法。</summary>
public sealed class SqlInvocations(SqlTextResolver resolver)
{
    private SqlStringBuilders? builders;

    public SqlValues? ResolveInvocation(InvocationExpressionSyntax invocation, SemanticModel model, SqlFrame frame)
    {
        if (model.GetOperation(invocation) is not IInvocationOperation operation)
        {
            return null;
        }

        if (IsStringJoin(operation.TargetMethod))
        {
            return new SqlJoinParts(resolver).ResolveJoin(operation, model, frame);
        }

        if (operation is { TargetMethod.Name: nameof(ToString), Instance: ILocalReferenceOperation { Local: var local } } && SqlStringBuilders.IsBuilder(local.Type))
        {
            builders ??= new SqlStringBuilders(resolver);

            return builders.ResolveBuilder(local, model, frame);
        }

        return FollowReturn(operation, frame, resolver.ResolveText) ?? ResolveReceiverPrefix(operation, model, frame);
    }

    public SqlValues? ResolveTupleElement(ExpressionSyntax expression, int position, SemanticModel model, SqlFrame frame)
    {
        if (frame.IsExhausted)
        {
            return null;
        }

        var deeper = frame.Deeper();

        return expression switch
        {
            TupleExpressionSyntax tuple when position < tuple.Arguments.Count => resolver.ResolveText(tuple.Arguments[position].Expression, model, deeper),
            ParenthesizedExpressionSyntax parenthesized => ResolveTupleElement(parenthesized.Expression, position, model, deeper),
            InvocationExpressionSyntax invocation when model.GetOperation(invocation) is IInvocationOperation operation
                => FollowReturn(operation, deeper, (returned, calleeModel, calleeFrame) => ResolveTupleElement(returned, position, calleeModel, calleeFrame)),
            _ => null,
        };
    }

    private static bool IsStringJoin(IMethodSymbol method)
    {
        return method is { Name: nameof(string.Join), ContainingType.SpecialType: SpecialType.System_String };
    }

    private static bool IsFollowable(IMethodSymbol method)
    {
        var isOverridable = method.IsVirtual || method.IsAbstract || (method.IsOverride && !method.IsSealed && !method.ContainingType.IsSealed);

        return !isOverridable && !method.IsExtern && method.DeclaringSyntaxReferences.Length == 1;
    }

    private static bool StartsWithParameter(ExpressionSyntax expression, IParameterSymbol parameter, SemanticModel model, out bool hasTail)
    {
        hasTail = expression is not IdentifierNameSyntax;

        var head = expression switch
        {
            IdentifierNameSyntax identifier => identifier,
            InterpolatedStringExpressionSyntax { Contents: [InterpolationSyntax first, ..] } => first.Expression,
            BinaryExpressionSyntax binary => FindLeftmostOperand(binary),
            _ => null,
        };

        return head is not null && SymbolEqualityComparer.Default.Equals(model.GetSymbolInfo(head).Symbol, parameter);
    }

    private static ExpressionSyntax FindLeftmostOperand(BinaryExpressionSyntax binary)
    {
        var left = binary.Left;

        while (left is BinaryExpressionSyntax nested)
        {
            left = nested.Left;
        }

        return left;
    }

    private SqlValues? FollowReturn(IInvocationOperation operation, SqlFrame frame, Func<ExpressionSyntax, SemanticModel, SqlFrame, SqlValues?> resolveReturned)
    {
        var method = operation.TargetMethod.ReducedFrom ?? operation.TargetMethod.OriginalDefinition;
        var declaration = IsFollowable(method) ? method.DeclaringSyntaxReferences[0].GetSyntax() : null;
        var calleeModel = declaration is null ? null : resolver.FindModel(declaration.SyntaxTree);
        var returned = declaration is null ? [] : ReturnedExpressions.ListReturned(declaration);

        if (calleeModel is null || returned.Count != 1)
        {
            return null;
        }

        var calleeFrame = resolver.Parameters.BindArguments(operation, frame);

        return resolveReturned(returned[0], calleeModel, calleeFrame);
    }

    private SqlValues? ResolveReceiverPrefix(IInvocationOperation operation, SemanticModel model, SqlFrame frame)
    {
        var method = operation.TargetMethod.ReducedFrom ?? operation.TargetMethod.OriginalDefinition;
        var isStringExtension = method is { IsExtensionMethod: true, ReturnType.SpecialType: SpecialType.System_String, Parameters: [{ Type.SpecialType: SpecialType.System_String }, ..] };
        var declaration = isStringExtension && IsFollowable(method) ? method.DeclaringSyntaxReferences[0].GetSyntax() : null;
        var calleeModel = declaration is null ? null : resolver.FindModel(declaration.SyntaxTree);

        if (declaration is null || calleeModel is null || operation.Arguments is not [{ Value.Syntax: ExpressionSyntax receiverExpression }, ..])
        {
            return null;
        }

        var returnedExpressions = ReturnedExpressions.ListReturned(declaration);
        var hasAnyTail = false;

        foreach (var returned in returnedExpressions)
        {
            if (!StartsWithParameter(returned, method.Parameters[0], calleeModel, out var hasTail))
            {
                return null;
            }

            hasAnyTail |= hasTail;
        }

        var receiverText = returnedExpressions.Count == 0 ? null : resolver.ResolveText(receiverExpression, model, frame);

        return receiverText is null || !hasAnyTail ? receiverText : receiverText.Map(text => $"{text} {SqlTextResolver.Hole}");
    }
}
