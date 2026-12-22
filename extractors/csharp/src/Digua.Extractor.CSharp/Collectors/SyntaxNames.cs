using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>只看語法讀出名字，用來在解析符號之前先略過不可能符合的節點。</summary>
public static class SyntaxNames
{
    public static string ReadName(ExpressionSyntax expression)
    {
        return expression switch
        {
            MemberAccessExpressionSyntax memberAccess => memberAccess.Name.Identifier.ValueText,
            MemberBindingExpressionSyntax memberBinding => memberBinding.Name.Identifier.ValueText,
            SimpleNameSyntax simpleName => simpleName.Identifier.ValueText,
            ParenthesizedExpressionSyntax parenthesized => ReadName(parenthesized.Expression),
            PostfixUnaryExpressionSyntax postfix => ReadName(postfix.Operand),
            _ => string.Empty,
        };
    }

    public static bool HasAnyIdentifier(SyntaxNode root, IReadOnlySet<string> names)
    {
        return root.DescendantNodes().OfType<SimpleNameSyntax>().Any(name => names.Contains(name.Identifier.ValueText));
    }
}
