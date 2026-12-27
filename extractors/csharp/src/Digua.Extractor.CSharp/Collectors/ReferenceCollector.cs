using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>從一段程式收集呼叫邊：呼叫、new、把方法當參數傳。</summary>
public static class ReferenceCollector
{
    private const int DetailLength = 120;

    public static void CollectReferences(string ownerId, SyntaxNode scope, SourceContext context)
    {
        var nodes = scope.DescendantNodes(child => child == scope || !(ResolverLambdas.IsResolverLambda(child) || MinimalApiRoutes.IsEndpointHandler(child)));

        foreach (var node in nodes)
        {
            CollectNode(ownerId, node, context);
        }
    }

    private static void CollectNode(string ownerId, SyntaxNode node, SourceContext context)
    {
        switch (node)
        {
            case InvocationExpressionSyntax invocation:
                CollectInvocation(ownerId, invocation, context);
                break;
            case BaseObjectCreationExpressionSyntax creation:
                AddEdge(ownerId, FindMethod(creation, context), EdgeResolution.Exact, creation, context);
                DbAccessCollector.CollectCreation(ownerId, creation, context);
                EntityChangeCollector.CollectCreation(ownerId, creation, context);
                break;
            case AssignmentExpressionSyntax assignment:
                DbAccessCollector.CollectAssignment(ownerId, assignment, context);
                EntityChangeCollector.CollectAssignment(ownerId, assignment.Left, context);
                break;
            case PrefixUnaryExpressionSyntax or PostfixUnaryExpressionSyntax:
                EntityChangeCollector.CollectStep(ownerId, node, context);
                break;
            case ConstructorInitializerSyntax initializer:
                AddEdge(ownerId, FindMethod(initializer, context), EdgeResolution.Exact, initializer, context);
                break;
            case MemberAccessExpressionSyntax memberAccess:
                EfCoreAccessCollector.CollectMemberAccess(ownerId, memberAccess, context);
                break;
            case ElementAccessExpressionSyntax elementAccess:
                PropertyReferences.CollectElementAccess(ownerId, elementAccess, context);
                break;
            case SimpleNameSyntax name:
                CollectName(ownerId, name, context);
                break;
        }
    }

    private static void CollectName(string ownerId, SimpleNameSyntax name, SourceContext context)
    {
        PropertyReferences.CollectNameAccess(ownerId, name, context);

        if (IsMethodGroup(name))
        {
            AddEdge(ownerId, FindMethod(name, context), EdgeResolution.Delegate, name, context);
        }
    }

    private static void CollectInvocation(string ownerId, InvocationExpressionSyntax invocation, SourceContext context)
    {
        if (invocation.Expression is IdentifierNameSyntax { Identifier.ValueText: "nameof" })
        {
            return;
        }

        var method = FindMethod(invocation, context);

        if (method is not null)
        {
            AddEdge(ownerId, method, EdgeResolution.Exact, invocation, context);
            AddDispatch(ownerId, invocation, method, context);
            DbAccessCollector.CollectInvocation(ownerId, invocation, method, context);
            DapperContribAccess.CollectInvocation(ownerId, invocation, method, context);
            EfCoreAccessCollector.CollectInvocation(ownerId, invocation, method, context);
            ExternalCallCollector.CollectInvocation(ownerId, invocation, method, context);
            EntityChangeCollector.CollectSave(ownerId, method, context);

            foreach (var batchMethod in DataLoaderBatches.FindBatchMethods(invocation, method, context.Model))
            {
                AddEdge(ownerId, batchMethod, EdgeResolution.Delegate, invocation, context);
            }

            return;
        }

        var reason = IsDynamic(invocation, context) ? UnresolvedReason.Dynamic : UnresolvedReason.UnresolvedSymbol;
        var detail = invocation.Expression.ToString();
        var evidence = new EvidenceEntry(context.RelativePath, context.LocateLine(invocation));

        context.Builder.AddUnresolved(new UnresolvedEntry(ownerId, reason, detail.Length > DetailLength ? detail[..DetailLength] : detail, evidence));
    }

    private static void AddDispatch(string ownerId, InvocationExpressionSyntax invocation, IMethodSymbol method, SourceContext context)
    {
        if (DispatchMembers.IsBaseReceiver(invocation))
        {
            return;
        }

        var thisType = DispatchMembers.IsThisReceiver(invocation) ? context.ThisType : null;
        var target = context.Dispatch.FindTarget(method, thisType);

        if (target is not null)
        {
            var evidence = new EvidenceEntry(context.RelativePath, context.LocateLine(invocation));

            context.Builder.AddDispatch(new DispatchEntry(ownerId, SymbolIds.CreateId(method), target.ToId, evidence, target.Registration));
        }
    }

    private static IMethodSymbol? FindMethod(SyntaxNode node, SourceContext context)
    {
        var symbolInfo = context.Model.GetSymbolInfo(node);

        return symbolInfo.Symbol as IMethodSymbol ?? symbolInfo.CandidateSymbols.OfType<IMethodSymbol>().FirstOrDefault();
    }

    private static bool IsDynamic(InvocationExpressionSyntax invocation, SourceContext context)
    {
        var expressionType = context.Model.GetTypeInfo(invocation.Expression).Type;

        return expressionType?.TypeKind == TypeKind.Dynamic;
    }

    private static bool IsMethodGroup(SimpleNameSyntax name)
    {
        var expression = name.Parent switch
        {
            MemberAccessExpressionSyntax memberAccess when memberAccess.Name == name => memberAccess,
            MemberBindingExpressionSyntax memberBinding => memberBinding,
            _ => (ExpressionSyntax)name,
        };
        var isInvoked = expression.Parent is InvocationExpressionSyntax invocation && invocation.Expression == expression;
        var isInsideNameof = name.Ancestors().OfType<InvocationExpressionSyntax>().Any(ancestor => ancestor.Expression is IdentifierNameSyntax { Identifier.ValueText: "nameof" });
        var isInsideAttribute = name.Ancestors().OfType<AttributeSyntax>().Any();

        return !isInvoked && !isInsideNameof && !isInsideAttribute;
    }

    private static void AddEdge(string ownerId, IMethodSymbol? method, EdgeResolution resolution, SyntaxNode node, SourceContext context)
    {
        if (method is null || method.MethodKind == MethodKind.DelegateInvoke)
        {
            return;
        }

        if (resolution == EdgeResolution.Delegate && method.MethodKind is not MethodKind.Ordinary)
        {
            return;
        }

        var targetId = SymbolIds.CreateId(method);
        var evidence = new EvidenceEntry(context.RelativePath, context.LocateLine(node));

        if (targetId != ownerId)
        {
            context.Builder.AddEdge(new EdgeEntry(ownerId, targetId, EdgeKind.Calls, resolution, evidence));
        }
    }
}
