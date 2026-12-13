using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>收集介面、多型或有自訂實作的屬性存取邊，略過單純資料 auto-property 與 EF Core DbSet。</summary>
public static class PropertyReferences
{
    private const string CompilerGeneratedAttribute = "System.Runtime.CompilerServices.CompilerGeneratedAttribute";

    public static bool IsDbSetProperty(IPropertySymbol property)
    {
        return EfCoreModel.IsDbContext(property.ContainingType) && EfCoreModel.FindDbSetEntity(property.Type) is not null;
    }

    public static void CollectNameAccess(string ownerId, SimpleNameSyntax name, SourceContext context)
    {
        if (IsExcludedContext(name))
        {
            return;
        }

        var expression = UnwrapExpression(name);

        if (FindProperty(expression, context) is { } property)
        {
            RecordPropertyAccess(ownerId, property, expression, context);
        }
    }

    public static void CollectElementAccess(string ownerId, ElementAccessExpressionSyntax elementAccess, SourceContext context)
    {
        if (FindProperty(elementAccess, context) is { } property)
        {
            RecordPropertyAccess(ownerId, property, elementAccess, context);
        }
    }

    private static void RecordPropertyAccess(string ownerId, IPropertySymbol property, ExpressionSyntax expression, SourceContext context)
    {
        if (IsDbSetProperty(property))
        {
            return;
        }

        foreach (var accessor in ListAccessedMethods(property, expression))
        {
            if (IsTrackedAccessor(property, accessor))
            {
                AddAccessorEdge(ownerId, accessor, expression, context);
            }
        }
    }

    private static IPropertySymbol? FindProperty(ExpressionSyntax expression, SourceContext context)
    {
        var symbolInfo = context.Model.GetSymbolInfo(expression);

        return symbolInfo.Symbol as IPropertySymbol ?? symbolInfo.CandidateSymbols.OfType<IPropertySymbol>().FirstOrDefault();
    }

    private static IEnumerable<IMethodSymbol> ListAccessedMethods(IPropertySymbol property, ExpressionSyntax expression)
    {
        var (reads, writes) = ClassifyAccess(expression);

        if (reads && property.GetMethod is { } getter)
        {
            yield return getter;
        }

        if (writes && property.SetMethod is { } setter)
        {
            yield return setter;
        }
    }

    private static (bool Reads, bool Writes) ClassifyAccess(ExpressionSyntax expression)
    {
        if (expression.Parent is AssignmentExpressionSyntax assignment && assignment.Left == expression)
        {
            if (assignment.IsKind(SyntaxKind.SimpleAssignmentExpression))
            {
                return assignment.Right is InitializerExpressionSyntax ? (true, false) : (false, true);
            }

            return (true, true);
        }

        if (IsIncrementOrDecrement(expression.Parent))
        {
            return (true, true);
        }

        return (true, false);
    }

    private static bool IsIncrementOrDecrement(SyntaxNode? node)
    {
        return node is PrefixUnaryExpressionSyntax or PostfixUnaryExpressionSyntax
            && node.Kind() is SyntaxKind.PreIncrementExpression
                or SyntaxKind.PreDecrementExpression
                or SyntaxKind.PostIncrementExpression
                or SyntaxKind.PostDecrementExpression;
    }

    private static bool IsTrackedAccessor(IPropertySymbol property, IMethodSymbol accessor)
    {
        if (property.ContainingType?.TypeKind == TypeKind.Interface || property.IsAbstract || property.IsVirtual || property.IsOverride)
        {
            return true;
        }

        return HasCustomBody(accessor);
    }

    private static bool HasCustomBody(IMethodSymbol accessor)
    {
        if (accessor.IsImplicitlyDeclared)
        {
            return false;
        }

        if (accessor.DeclaringSyntaxReferences.Length == 0)
        {
            return !HasCompilerGeneratedAttribute(accessor);
        }

        return accessor.DeclaringSyntaxReferences.Any(reference => IsCustomAccessorSyntax(reference.GetSyntax()));
    }

    private static bool HasCompilerGeneratedAttribute(IMethodSymbol accessor)
    {
        return accessor.GetAttributes().Any(attribute => attribute.AttributeClass?.ToDisplayString() == CompilerGeneratedAttribute);
    }

    private static bool IsCustomAccessorSyntax(SyntaxNode syntax)
    {
        return syntax switch
        {
            AccessorDeclarationSyntax accessor => accessor.Body is not null || accessor.ExpressionBody is not null,
            ArrowExpressionClauseSyntax => true,
            PropertyDeclarationSyntax property => property.ExpressionBody is not null,
            IndexerDeclarationSyntax indexer => indexer.ExpressionBody is not null,
            _ => false,
        };
    }

    private static ExpressionSyntax UnwrapExpression(SimpleNameSyntax name)
    {
        return name.Parent switch
        {
            MemberAccessExpressionSyntax memberAccess when memberAccess.Name == name => memberAccess,
            MemberBindingExpressionSyntax memberBinding when memberBinding.Name == name => memberBinding,
            _ => name,
        };
    }

    private static bool IsExcludedContext(SimpleNameSyntax name)
    {
        var isInsideNameof = name.Ancestors().OfType<InvocationExpressionSyntax>().Any(ancestor => ancestor.Expression is IdentifierNameSyntax { Identifier.ValueText: "nameof" });
        var isInsideAttribute = name.Ancestors().OfType<AttributeSyntax>().Any();

        return isInsideNameof || isInsideAttribute;
    }

    private static void AddAccessorEdge(string ownerId, IMethodSymbol accessor, SyntaxNode node, SourceContext context)
    {
        var targetId = SymbolIds.CreateId(accessor);

        if (targetId != ownerId)
        {
            var evidence = new EvidenceEntry(context.RelativePath, context.LocateLine(node));

            context.Builder.AddEdge(new EdgeEntry(ownerId, targetId, EdgeKind.Calls, EdgeResolution.Exact, evidence));
        }
    }
}
