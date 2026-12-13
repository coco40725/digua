using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>從快取讀寫呼叫的參數或外層反序列化泛型推斷值的 C# 型別，供畫面標示 Key 對應的結構。</summary>
public static class CacheValueTypes
{
    private static readonly HashSet<string> SerializeMethods = new(StringComparer.Ordinal) { "Serialize", "SerializeObject" };
    private static readonly HashSet<string> DeserializeMethods = new(StringComparer.Ordinal) { "Deserialize", "DeserializeObject" };
    private static readonly HashSet<string> IgnoredTypeNames = new(StringComparer.Ordinal) { "string", "object", "byte[]", "RedisValue", "ReadOnlyMemory<byte>" };

    public static string? FindValueTypeSuffix(InvocationExpressionSyntax invocation, IInvocationOperation? operation, SemanticModel model)
    {
        var writtenType = FindWrittenValueType(operation, model);

        if (writtenType is not null)
        {
            return $" ({writtenType})";
        }

        var readType = FindDeserializedType(invocation, model);

        return readType is null ? null : $" -> {readType}";
    }

    private static string? FindWrittenValueType(IInvocationOperation? operation, SemanticModel model)
    {
        var valueArgument = operation?.Arguments.FirstOrDefault(candidate => candidate.Parameter?.Name == "value" && !candidate.IsImplicit);

        if (valueArgument?.Value.Syntax is not ExpressionSyntax expression)
        {
            return null;
        }

        var unwrapped = UnwrapSerializedArgument(expression, model) ?? expression;

        return DescribeValueType(model.GetTypeInfo(unwrapped).Type);
    }

    private static ExpressionSyntax? UnwrapSerializedArgument(ExpressionSyntax expression, SemanticModel model)
    {
        if (expression is not InvocationExpressionSyntax call || model.GetSymbolInfo(call).Symbol is not IMethodSymbol method)
        {
            return null;
        }

        return SerializeMethods.Contains(method.Name) ? call.ArgumentList.Arguments.FirstOrDefault()?.Expression : null;
    }

    private static string? FindDeserializedType(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var outerCall = FindOuterInvocation(invocation);

        if (outerCall is null || model.GetSymbolInfo(outerCall).Symbol is not IMethodSymbol method)
        {
            return null;
        }

        if (!DeserializeMethods.Contains(method.Name) || method.TypeArguments.Length == 0)
        {
            return null;
        }

        return DescribeValueType(method.TypeArguments[0]);
    }

    private static InvocationExpressionSyntax? FindOuterInvocation(SyntaxNode node)
    {
        var current = node.Parent;

        while (IsPassThroughParent(current))
        {
            current = current!.Parent;
        }

        return current is ArgumentSyntax { Parent: ArgumentListSyntax { Parent: InvocationExpressionSyntax outer } } ? outer : null;
    }

    private static bool IsPassThroughParent(SyntaxNode? node)
    {
        return node is AwaitExpressionSyntax
            or ParenthesizedExpressionSyntax
            or CastExpressionSyntax
            or MemberAccessExpressionSyntax
            or InvocationExpressionSyntax { ArgumentList.Arguments.Count: 0 }
            || (node is BinaryExpressionSyntax binary && binary.IsKind(SyntaxKind.CoalesceExpression));
    }

    private static string? DescribeValueType(ITypeSymbol? type)
    {
        if (type is null || type.TypeKind == TypeKind.Error)
        {
            return null;
        }

        var display = type.ToDisplayString(SymbolDisplayFormat.MinimallyQualifiedFormat).TrimEnd('?');

        return IgnoredTypeNames.Contains(display) ? null : display;
    }
}
