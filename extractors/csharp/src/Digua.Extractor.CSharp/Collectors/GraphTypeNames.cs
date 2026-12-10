using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>GraphQL.NET 型別在 schema 裡的名字：建構子裡的 Name = "..."，沒有就是 class 名去掉結尾的 Type。</summary>
public static class GraphTypeNames
{
    private const string TypeSuffix = "Type";

    public static bool IsGraphType(INamedTypeSymbol? type)
    {
        return SymbolTraits.EnumerateBaseTypes(type).Any(baseType => baseType.Name.EndsWith("GraphType", StringComparison.Ordinal));
    }

    public static string GetTypeName(INamedTypeSymbol type)
    {
        var declaredName = type.DeclaringSyntaxReferences
            .Select(reference => reference.GetSyntax())
            .OfType<TypeDeclarationSyntax>()
            .SelectMany(declaration => declaration.Members.OfType<ConstructorDeclarationSyntax>())
            .SelectMany(constructor => constructor.DescendantNodes().OfType<AssignmentExpressionSyntax>())
            .Select(FindAssignedName)
            .FirstOrDefault(name => name is not null);

        return declaredName ?? RemoveTypeSuffix(type.Name);
    }

    private static string? FindAssignedName(AssignmentExpressionSyntax assignment)
    {
        var target = assignment.Left switch
        {
            IdentifierNameSyntax identifier => identifier.Identifier.ValueText,
            MemberAccessExpressionSyntax { Expression: ThisExpressionSyntax } memberAccess => memberAccess.Name.Identifier.ValueText,
            _ => null,
        };
        var isStringLiteral = assignment.Right.IsKind(SyntaxKind.StringLiteralExpression);

        return target == "Name" && isStringLiteral ? ((LiteralExpressionSyntax)assignment.Right).Token.ValueText : null;
    }

    public static string RemoveTypeSuffix(string className)
    {
        var hasSuffix = className.Length > TypeSuffix.Length && className.EndsWith(TypeSuffix, StringComparison.Ordinal);

        return hasSuffix ? className[..^TypeSuffix.Length] : className;
    }
}
