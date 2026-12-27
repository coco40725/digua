using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>EF Core 追蹤的修改：建立 entity、改 entity 的屬性，以及呼叫 SaveChanges 的地方。</summary>
public static class EntityChangeCollector
{
    public static void CollectCreation(string ownerId, BaseObjectCreationExpressionSyntax creation, SourceContext context)
    {
        AddChange(ownerId, context.Model.GetTypeInfo(creation).Type, creation, context);
    }

    public static void CollectAssignment(string ownerId, ExpressionSyntax target, SourceContext context)
    {
        if (context.Model.GetSymbolInfo(target).Symbol is IPropertySymbol { IsStatic: false } property)
        {
            AddChange(ownerId, FindChangedType(target, property, context), target, context);
        }
    }

    public static void CollectStep(string ownerId, SyntaxNode step, SourceContext context)
    {
        var operand = step switch
        {
            PrefixUnaryExpressionSyntax prefix when prefix.Kind() is SyntaxKind.PreIncrementExpression or SyntaxKind.PreDecrementExpression => prefix.Operand,
            PostfixUnaryExpressionSyntax postfix when postfix.Kind() is SyntaxKind.PostIncrementExpression or SyntaxKind.PostDecrementExpression => postfix.Operand,
            _ => null,
        };

        if (operand is not null)
        {
            CollectAssignment(ownerId, operand, context);
        }
    }

    public static void CollectSave(string ownerId, IMethodSymbol method, SourceContext context)
    {
        if (method.Name is "SaveChanges" or "SaveChangesAsync" && EfCoreModel.IsDbContext(method.ContainingType))
        {
            context.Builder.AddEntitySave(ownerId);
        }
    }

    private static ITypeSymbol? FindChangedType(ExpressionSyntax target, IPropertySymbol property, SourceContext context)
    {
        return target is MemberAccessExpressionSyntax memberAccess
            ? context.Model.GetTypeInfo(memberAccess.Expression).Type
            : property.ContainingType;
    }

    private static void AddChange(string ownerId, ITypeSymbol? changedType, SyntaxNode node, SourceContext context)
    {
        if (changedType is INamedTypeSymbol entity && context.EfCoreModel.HasDbSet(entity))
        {
            var evidence = new EvidenceEntry(context.RelativePath, context.LocateLine(node));

            context.Builder.AddEntityChange(new EntityChangeEntry(ownerId, context.EfCoreModel.GetTableName(entity), evidence));
        }
    }
}
