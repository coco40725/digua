using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一個方法、屬性或 accessor 會 return 的運算式；不含裡面 lambda 和區域函式的 return。</summary>
public static class ReturnedExpressions
{
    public static IReadOnlyList<ExpressionSyntax> ListReturned(SyntaxNode declaration)
    {
        var expressionBody = declaration switch
        {
            MethodDeclarationSyntax method => method.ExpressionBody,
            PropertyDeclarationSyntax property => property.ExpressionBody,
            AccessorDeclarationSyntax accessor => accessor.ExpressionBody,
            LocalFunctionStatementSyntax localFunction => localFunction.ExpressionBody,
            _ => null,
        };

        if (expressionBody is not null)
        {
            return [expressionBody.Expression];
        }

        return declaration.DescendantNodes(node => node == declaration || node is not (AnonymousFunctionExpressionSyntax or LocalFunctionStatementSyntax))
            .OfType<ReturnStatementSyntax>()
            .Select(statement => statement.Expression)
            .OfType<ExpressionSyntax>()
            .ToList();
    }
}
