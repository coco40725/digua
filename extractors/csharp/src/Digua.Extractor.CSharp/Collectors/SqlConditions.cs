using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>條件運算子的條件算得出來時的值：布林常數、呼叫端代入布林常數的參數，以及它們的 !；其他情況是 null。</summary>
public static class SqlConditions
{
    public static bool? Evaluate(ExpressionSyntax condition, SemanticModel model, SqlFrame frame)
    {
        if (model.GetConstantValue(condition) is { HasValue: true, Value: bool constant })
        {
            return constant;
        }

        return condition switch
        {
            ParenthesizedExpressionSyntax parenthesized => Evaluate(parenthesized.Expression, model, frame),
            PrefixUnaryExpressionSyntax negation when negation.IsKind(SyntaxKind.LogicalNotExpression) => !Evaluate(negation.Operand, model, frame),
            IdentifierNameSyntax identifier when model.GetSymbolInfo(identifier).Symbol is IParameterSymbol parameter => frame.FindFlag(parameter),
            _ => null,
        };
    }
}
