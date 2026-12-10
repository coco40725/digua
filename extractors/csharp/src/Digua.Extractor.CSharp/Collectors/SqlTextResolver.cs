using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把送給資料庫的 SQL 參數還原成字串；插值裡算不出來的部分換成佔位符。</summary>
public static class SqlTextResolver
{
    public const string Hole = "__digua_hole__";

    private const int MaxDepth = 8;

    public static string? ResolveText(ExpressionSyntax expression, SemanticModel model)
    {
        return ResolveExpression(expression, model, 0);
    }

    private static string? ResolveExpression(ExpressionSyntax expression, SemanticModel model, int depth)
    {
        if (depth > MaxDepth)
        {
            return null;
        }

        var constant = model.GetConstantValue(expression);

        if (constant.HasValue)
        {
            return constant.Value as string;
        }

        return expression switch
        {
            InterpolatedStringExpressionSyntax interpolated => ResolveInterpolated(interpolated, model, depth),
            BinaryExpressionSyntax binary when binary.IsKind(SyntaxKind.AddExpression) => ResolveConcatenation(binary, model, depth),
            ParenthesizedExpressionSyntax parenthesized => ResolveExpression(parenthesized.Expression, model, depth + 1),
            IdentifierNameSyntax or MemberAccessExpressionSyntax => ResolveSymbol(model.GetSymbolInfo(expression).Symbol, expression, model, depth),
            _ => null,
        };
    }

    private static string ResolveInterpolated(InterpolatedStringExpressionSyntax interpolated, SemanticModel model, int depth)
    {
        var parts = interpolated.Contents.Select(content => content switch
        {
            InterpolatedStringTextSyntax text => text.TextToken.ValueText,
            InterpolationSyntax hole => ResolveExpression(hole.Expression, model, depth + 1) ?? Hole,
            _ => Hole,
        });

        return string.Concat(parts);
    }

    private static string? ResolveConcatenation(BinaryExpressionSyntax binary, SemanticModel model, int depth)
    {
        var left = ResolveExpression(binary.Left, model, depth + 1);
        var right = ResolveExpression(binary.Right, model, depth + 1);

        return left is null || right is null ? null : left + right;
    }

    private static string? ResolveSymbol(ISymbol? symbol, ExpressionSyntax usage, SemanticModel model, int depth)
    {
        var initializer = symbol switch
        {
            ILocalSymbol local when !IsReassigned(local, usage, model) => FindInitializer(local),
            IFieldSymbol field when field.IsReadOnly || IsNeverReassigned(field, model.Compilation) => FindInitializer(field),
            _ => null,
        };

        if (initializer is null)
        {
            return null;
        }

        var initializerModel = initializer.SyntaxTree == model.SyntaxTree ? model : model.Compilation.GetSemanticModel(initializer.SyntaxTree);

        return ResolveExpression(initializer, initializerModel, depth + 1);
    }

    private static ExpressionSyntax? FindInitializer(ISymbol symbol)
    {
        var declarator = symbol.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax() as VariableDeclaratorSyntax;

        return declarator?.Initializer?.Value;
    }

    private static bool IsNeverReassigned(IFieldSymbol field, Compilation compilation)
    {
        if (field.DeclaredAccessibility != Accessibility.Private)
        {
            return false;
        }

        return field.ContainingType.DeclaringSyntaxReferences
            .Select(reference => reference.GetSyntax())
            .All(declaration => !AssignsField(declaration, field, compilation.GetSemanticModel(declaration.SyntaxTree)));
    }

    private static bool AssignsField(SyntaxNode declaration, IFieldSymbol field, SemanticModel model)
    {
        return declaration
            .DescendantNodes()
            .OfType<AssignmentExpressionSyntax>()
            .Any(assignment => SymbolEqualityComparer.Default.Equals(model.GetSymbolInfo(assignment.Left).Symbol, field));
    }

    private static bool IsReassigned(ILocalSymbol local, ExpressionSyntax usage, SemanticModel model)
    {
        var member = usage.Ancestors().FirstOrDefault(ancestor => ancestor is BaseMethodDeclarationSyntax or AccessorDeclarationSyntax or LambdaExpressionSyntax or LocalFunctionStatementSyntax);

        if (member is null)
        {
            return true;
        }

        return member
            .DescendantNodes()
            .OfType<AssignmentExpressionSyntax>()
            .Any(assignment => SymbolEqualityComparer.Default.Equals(model.GetSymbolInfo(assignment.Left).Symbol, local));
    }
}
