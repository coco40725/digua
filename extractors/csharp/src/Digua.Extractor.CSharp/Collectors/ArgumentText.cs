using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把參數還原成字串：常數照抄，插值與字串相加裡算不出來的部分寫成 {運算式}。</summary>
public static class ArgumentText
{
    public static string? RenderText(ExpressionSyntax expression, SemanticModel model)
    {
        if (model.GetConstantValue(expression).Value is string constantText)
        {
            return constantText;
        }

        return expression switch
        {
            InterpolatedStringExpressionSyntax interpolated => string.Concat(interpolated.Contents.Select(content => RenderContent(content, model))),
            BinaryExpressionSyntax binary when binary.IsKind(SyntaxKind.AddExpression) && IsStringConcatenation(binary, model) => RenderPart(binary.Left, model) + RenderPart(binary.Right, model),
            ParenthesizedExpressionSyntax parenthesized => RenderText(parenthesized.Expression, model),
            _ => null,
        };
    }

    private static string RenderContent(InterpolatedStringContentSyntax content, SemanticModel model)
    {
        return content switch
        {
            InterpolatedStringTextSyntax text => text.TextToken.ValueText,
            InterpolationSyntax interpolation => RenderPart(interpolation.Expression, model),
            _ => string.Empty,
        };
    }

    private static string RenderPart(ExpressionSyntax expression, SemanticModel model)
    {
        var constantValue = model.GetConstantValue(expression);

        if (constantValue.HasValue)
        {
            return Convert.ToString(constantValue.Value, System.Globalization.CultureInfo.InvariantCulture) ?? string.Empty;
        }

        return RenderText(expression, model) ?? $"{{{expression}}}";
    }

    private static bool IsStringConcatenation(BinaryExpressionSyntax binary, SemanticModel model)
    {
        return model.GetTypeInfo(binary).Type?.SpecialType == SpecialType.System_String;
    }
}
