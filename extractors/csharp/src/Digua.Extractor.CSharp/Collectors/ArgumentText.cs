using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把參數還原成字串：常數照抄，區域變數與欄位往回追兩層，插值與字串相加裡算不出來的部分寫成 {運算式}。</summary>
public static class ArgumentText
{
    private const int MaxDepth = 2;

    public static string? RenderText(ExpressionSyntax expression, SemanticModel model)
    {
        return RenderText(expression, model, 0);
    }

    private static string? RenderText(ExpressionSyntax expression, SemanticModel model, int depth)
    {
        if (depth > MaxDepth)
        {
            return null;
        }

        if (model.GetConstantValue(expression).Value is string constantText)
        {
            return constantText;
        }

        return expression switch
        {
            InterpolatedStringExpressionSyntax interpolated => string.Concat(interpolated.Contents.Select(content => RenderContent(content, model, depth))),
            BinaryExpressionSyntax binary when binary.IsKind(SyntaxKind.AddExpression) && IsStringConcatenation(binary, model) => RenderPart(binary.Left, model, depth) + RenderPart(binary.Right, model, depth),
            ParenthesizedExpressionSyntax parenthesized => RenderText(parenthesized.Expression, model, depth),
            IdentifierNameSyntax identifier => RenderVariable(identifier, model, depth),
            _ => null,
        };
    }

    private static string? RenderVariable(IdentifierNameSyntax identifier, SemanticModel model, int depth)
    {
        var symbol = model.GetSymbolInfo(identifier).Symbol;

        if (symbol is not (ILocalSymbol or IFieldSymbol))
        {
            return null;
        }

        var initializer = FindInitializer(symbol, identifier.SyntaxTree);

        return initializer is null ? null : RenderText(initializer, model, depth + 1);
    }

    private static ExpressionSyntax? FindInitializer(ISymbol symbol, SyntaxTree tree)
    {
        var syntax = symbol.DeclaringSyntaxReferences.FirstOrDefault(reference => reference.SyntaxTree == tree)?.GetSyntax();

        return syntax is VariableDeclaratorSyntax declarator ? declarator.Initializer?.Value : null;
    }

    private static string RenderContent(InterpolatedStringContentSyntax content, SemanticModel model, int depth)
    {
        return content switch
        {
            InterpolatedStringTextSyntax text => text.TextToken.ValueText,
            InterpolationSyntax interpolation => RenderPart(interpolation.Expression, model, depth),
            _ => string.Empty,
        };
    }

    private static string RenderPart(ExpressionSyntax expression, SemanticModel model, int depth)
    {
        var constantValue = model.GetConstantValue(expression);

        if (constantValue.HasValue)
        {
            return Convert.ToString(constantValue.Value, System.Globalization.CultureInfo.InvariantCulture) ?? string.Empty;
        }

        return RenderText(expression, model, depth) ?? $"{{{expression}}}";
    }

    private static bool IsStringConcatenation(BinaryExpressionSyntax binary, SemanticModel model)
    {
        return model.GetTypeInfo(binary).Type?.SpecialType == SpecialType.System_String;
    }
}
