using System.Collections.Immutable;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>只放在 private 欄位、從沒傳出去的物件是哪幾個 new 建的；Only 是目前要看的那一個，沒有就全部不看。</summary>
public sealed record HeldConstructions(ImmutableDictionary<SyntaxNode, INamedTypeSymbol> HoldersBySite, SyntaxNode? Only)
{
    public static HeldConstructions Find(INamedTypeSymbol type, CallerIndex callers)
    {
        var holders = ImmutableDictionary.CreateBuilder<SyntaxNode, INamedTypeSymbol>();

        foreach (var site in type.InstanceConstructors.SelectMany(callers.ListCallSites).Select(operation => operation.Syntax))
        {
            if (callers.FindModel(site.SyntaxTree) is { } model && FindField(site, model) is { } field && IsKeptInside(field, callers))
            {
                holders[site] = field.ContainingType;
            }
        }

        return new HeldConstructions(holders.ToImmutable(), null);
    }

    public bool Allows(SyntaxNode site) => site == Only || !HoldersBySite.ContainsKey(site);

    private static IFieldSymbol? FindField(SyntaxNode site, SemanticModel model)
    {
        var symbol = site.Parent switch
        {
            EqualsValueClauseSyntax { Parent: VariableDeclaratorSyntax { Parent.Parent: FieldDeclarationSyntax } declarator } => model.GetDeclaredSymbol(declarator),
            AssignmentExpressionSyntax assignment when assignment.Right == site => model.GetSymbolInfo(assignment.Left).Symbol,
            _ => null,
        };

        return symbol is IFieldSymbol { DeclaredAccessibility: Accessibility.Private } field ? field : null;
    }

    private static bool IsKeptInside(IFieldSymbol field, CallerIndex callers)
    {
        return field.ContainingType.DeclaringSyntaxReferences
            .SelectMany(reference => reference.GetSyntax().DescendantNodes().OfType<IdentifierNameSyntax>())
            .Where(name => name.Identifier.ValueText == field.Name && IsReference(name, field, callers))
            .All(IsReceiverOrTarget);
    }

    private static bool IsReference(IdentifierNameSyntax name, IFieldSymbol field, CallerIndex callers)
    {
        var symbol = callers.FindModel(name.SyntaxTree)?.GetSymbolInfo(name).Symbol;

        return symbol is null || SymbolEqualityComparer.Default.Equals(symbol.OriginalDefinition, field.OriginalDefinition);
    }

    private static bool IsReceiverOrTarget(IdentifierNameSyntax name)
    {
        ExpressionSyntax reference = name.Parent is MemberAccessExpressionSyntax { Expression: ThisExpressionSyntax } qualified ? qualified : name;

        return reference.Parent switch
        {
            MemberAccessExpressionSyntax access => access.Expression == reference,
            ConditionalAccessExpressionSyntax access => access.Expression == reference,
            AssignmentExpressionSyntax assignment => assignment.Left == reference,
            _ => false,
        };
    }
}
