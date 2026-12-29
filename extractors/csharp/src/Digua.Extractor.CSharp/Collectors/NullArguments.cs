using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一次呼叫裡哪些參數確定是 null、哪些確定有給值；記在成員 id 後面，讀內容時跳過這次不會執行的那一邊。</summary>
public static class NullArguments
{
    private const string Marker = "#args:";

    public static string CreateCallId(IMethodSymbol method, ArgumentListSyntax? arguments, SemanticModel model)
    {
        var id = SymbolIds.CreateId(method);

        if (method.IsVirtual || method.IsAbstract || method.IsOverride || method.Parameters.IsEmpty)
        {
            return id;
        }

        var states = method.Parameters.Select(parameter => (parameter.Name, State: FindArgumentState(parameter, arguments, model))).Where(pair => pair.State is not null);

        return CreateId(id, states.Select(pair => $"{pair.Name}={(pair.State == true ? "null" : "set")}"));
    }

    public static string GetMemberId(string callId) => callId.Split(Marker)[0];

    public static string KeepParameters(string callId, IReadOnlySet<string> names)
    {
        return CreateId(GetMemberId(callId), ReadStates(callId).Where(pair => names.Contains(pair.Key)).Select(pair => $"{pair.Key}={(pair.Value ? "null" : "set")}"));
    }

    public static IEnumerable<string> ListTestedParameters(SyntaxNode scope)
    {
        foreach (var node in scope.DescendantNodes())
        {
            if (FindTestedName(node) is { } name)
            {
                yield return name;
            }
        }
    }

    public static HashSet<SyntaxNode> FindDeadNodes(SyntaxNode scope, string callId)
    {
        var states = ReadStates(callId);

        return states.Count == 0 ? [] : scope.DescendantNodes().Select(node => FindDeadBranch(node, states)).OfType<SyntaxNode>().ToHashSet();
    }

    private static string CreateId(string memberId, IEnumerable<string> states)
    {
        var text = string.Join(',', states);

        return text.Length == 0 ? memberId : $"{memberId}{Marker}{text}";
    }

    private static Dictionary<string, bool> ReadStates(string callId)
    {
        var parts = callId.Split(Marker);

        return parts.Length == 1 ? [] : parts[1].Split(',').Select(state => state.Split('=')).ToDictionary(pair => pair[0], pair => pair[1] == "null", StringComparer.Ordinal);
    }

    private static bool? FindArgumentState(IParameterSymbol parameter, ArgumentListSyntax? arguments, SemanticModel model)
    {
        var named = arguments?.Arguments.FirstOrDefault(argument => argument.NameColon?.Name.Identifier.ValueText == parameter.Name);
        var positional = arguments?.Arguments.ElementAtOrDefault(parameter.Ordinal);
        var argument = named ?? (positional?.NameColon is null ? positional : null);

        if (argument is null)
        {
            return parameter is { HasExplicitDefaultValue: true, ExplicitDefaultValue: null, Type.IsValueType: false } ? true : null;
        }

        return argument.Expression switch
        {
            LiteralExpressionSyntax literal => literal.IsKind(SyntaxKind.NullLiteralExpression),
            BaseObjectCreationExpressionSyntax => false,
            var expression when IsMockObject(expression, model) => false,
            IdentifierNameSyntax name when model.GetSymbolInfo(name).Symbol is ILocalSymbol local => HasCreatedValue(local, model) ? false : null,
            _ => null,
        };
    }

    private static bool HasCreatedValue(ILocalSymbol local, SemanticModel model)
    {
        var value = (local.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax() as VariableDeclaratorSyntax)?.Initializer?.Value;

        return value is BaseObjectCreationExpressionSyntax or InvocationExpressionSyntax || (value is not null && IsMockObject(value, model));
    }

    private static bool IsMockObject(ExpressionSyntax expression, SemanticModel model)
    {
        return expression is MemberAccessExpressionSyntax { Name.Identifier.ValueText: "Object" } access && model.GetTypeInfo(access.Expression).Type?.ContainingNamespace?.ToDisplayString() == "Moq";
    }

    private static string? FindTestedName(SyntaxNode node)
    {
        return node switch
        {
            BinaryExpressionSyntax binary when binary.IsKind(SyntaxKind.CoalesceExpression) => FindName(binary.Left),
            ExpressionSyntax expression => FindNullTest(expression)?.Name,
            _ => null,
        };
    }

    private static SyntaxNode? FindDeadBranch(SyntaxNode node, Dictionary<string, bool> states)
    {
        return node switch
        {
            BinaryExpressionSyntax binary when binary.IsKind(SyntaxKind.CoalesceExpression) && IsSet(FindName(binary.Left), states) => binary.Right,
            IfStatementSyntax statement => PickDeadBranch(EvaluateCondition(statement.Condition, states), statement.Statement, statement.Else),
            ConditionalExpressionSyntax conditional => PickDeadBranch(EvaluateCondition(conditional.Condition, states), conditional.WhenTrue, conditional.WhenFalse),
            _ => null,
        };
    }

    private static bool IsSet(string? name, Dictionary<string, bool> states) => name is not null && states.TryGetValue(name, out var isNull) && !isNull;

    private static SyntaxNode? PickDeadBranch(bool? outcome, SyntaxNode whenTrue, SyntaxNode? whenFalse)
    {
        return outcome switch
        {
            true => whenFalse,
            false => whenTrue,
            _ => null,
        };
    }

    private static bool? EvaluateCondition(ExpressionSyntax condition, Dictionary<string, bool> states)
    {
        if (condition is ParenthesizedExpressionSyntax parenthesized)
        {
            return EvaluateCondition(parenthesized.Expression, states);
        }

        if (condition is BinaryExpressionSyntax binary && (binary.IsKind(SyntaxKind.LogicalAndExpression) || binary.IsKind(SyntaxKind.LogicalOrExpression)))
        {
            var deciding = binary.IsKind(SyntaxKind.LogicalOrExpression);
            bool?[] sides = [EvaluateCondition(binary.Left, states), EvaluateCondition(binary.Right, states)];

            return sides.Contains(deciding) ? deciding : sides.All(side => side == !deciding) ? !deciding : null;
        }

        return FindNullTest(condition) is { } test && states.TryGetValue(test.Name, out var isNull) ? isNull == test.ExpectsNull : null;
    }

    private static (string Name, bool ExpectsNull)? FindNullTest(ExpressionSyntax expression)
    {
        return expression switch
        {
            BinaryExpressionSyntax binary when binary.Right.IsKind(SyntaxKind.NullLiteralExpression) && FindName(binary.Left) is { } name && (binary.IsKind(SyntaxKind.EqualsExpression) || binary.IsKind(SyntaxKind.NotEqualsExpression)) => (name, binary.IsKind(SyntaxKind.EqualsExpression)),
            IsPatternExpressionSyntax { Pattern: ConstantPatternSyntax pattern } test when IsNullPattern(pattern) && FindName(test.Expression) is { } name => (name, true),
            IsPatternExpressionSyntax { Pattern: UnaryPatternSyntax { Pattern: ConstantPatternSyntax pattern } } test when IsNullPattern(pattern) && FindName(test.Expression) is { } name => (name, false),
            _ => null,
        };
    }

    private static bool IsNullPattern(ConstantPatternSyntax pattern) => pattern.Expression.IsKind(SyntaxKind.NullLiteralExpression);

    private static string? FindName(ExpressionSyntax expression) => (expression as IdentifierNameSyntax)?.Identifier.ValueText;
}
