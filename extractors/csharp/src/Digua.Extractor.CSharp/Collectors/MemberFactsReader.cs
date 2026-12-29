using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>讀一段程式做了什麼，給判斷測試種類用。</summary>
public static class MemberFactsReader
{
    private static readonly HashSet<string> MockNamespaces = new(StringComparer.Ordinal) { "Moq", "NSubstitute", "FakeItEasy" };

    public static void ReadScope(SyntaxNode scope, SemanticModel model, string callId, MemberFacts facts)
    {
        var deferredFactories = scope.DescendantNodes().OfType<AnonymousFunctionExpressionSyntax>().Where(factory => IsRegistrationFactory(factory, model)).ToHashSet<SyntaxNode>();

        var skippedNodes = NullArguments.FindDeadNodes(scope, callId);

        skippedNodes.UnionWith(deferredFactories);

        foreach (var node in scope.DescendantNodesAndSelf(node => !skippedNodes.Contains(node)).Where(node => !skippedNodes.Contains(node)))
        {
            ReadNode(node, model, facts);
        }

        foreach (var creation in deferredFactories.SelectMany(factory => factory.DescendantNodes().OfType<BaseObjectCreationExpressionSyntax>()))
        {
            AddTypes(model.GetTypeInfo(creation).Type is { } type ? [type] : [], facts.RegisteredTypes);
        }
    }

    public static string CreateStaticStartId(ITypeSymbol type) => $"{SymbolIds.CreateId(type)}#static";

    private static void ReadNode(SyntaxNode node, SemanticModel model, MemberFacts facts)
    {
        switch (node)
        {
            case InvocationExpressionSyntax invocation:
                ReadInvocation(invocation, model, facts);
                break;
            case BaseObjectCreationExpressionSyntax or ConstructorInitializerSyntax or PrimaryConstructorBaseTypeSyntax:
                ReadConstruction(node, model, facts);
                break;
            case SimpleNameSyntax name:
                ReadName(name, model, facts);
                break;
        }
    }

    private static void ReadInvocation(InvocationExpressionSyntax invocation, SemanticModel model, MemberFacts facts)
    {
        if (invocation.Expression is IdentifierNameSyntax { Identifier.ValueText: "nameof" })
        {
            return;
        }

        var method = FindMethod(invocation, model);

        if (method is null)
        {
            facts.HasUnresolvedCall = true;

            return;
        }

        AddTouch(TestTouches.FindCall(method.ReducedFrom ?? method), facts);

        if (IsMockSource(method.ContainingType))
        {
            AddTypes(method.TypeArguments, facts.MockedTypes);
        }
        else if (IsRegistration(method.ReducedFrom ?? method))
        {
            AddTypes(method.TypeArguments, facts.RegisteredTypes);
        }
    }

    private static bool IsRegistrationFactory(AnonymousFunctionExpressionSyntax factory, SemanticModel model)
    {
        return factory.Parent is ArgumentSyntax { Parent.Parent: InvocationExpressionSyntax invocation } && FindMethod(invocation, model) is { } method && IsRegistration(method.ReducedFrom ?? method);
    }

    private static bool IsMockSource(INamedTypeSymbol? type) => type is not null && MockNamespaces.Contains(type.ContainingNamespace?.ToDisplayString() ?? string.Empty);

    private static bool IsRegistration(IMethodSymbol method) => method.Parameters.FirstOrDefault()?.Type.Name == "IServiceCollection";

    private static void AddTypes(IEnumerable<ITypeSymbol> types, HashSet<string> typeIds) => typeIds.UnionWith(types.OfType<INamedTypeSymbol>().Select(SymbolIds.CreateId));

    private static void ReadConstruction(SyntaxNode node, SemanticModel model, MemberFacts facts)
    {
        var constructor = FindMethod(node, model);

        if (constructor is null)
        {
            return;
        }

        facts.Calls.Add(NullArguments.CreateCallId(constructor, FindArguments(node), model));

        if (IsMockSource(constructor.ContainingType))
        {
            AddTypes(constructor.ContainingType.TypeArguments, facts.MockedTypes);
        }

        facts.CreatedTypes.Add(SymbolIds.CreateId(constructor.ContainingType));
        AddTouch(TestTouches.FindCreation(constructor), facts);
    }

    private static void ReadName(SimpleNameSyntax name, SemanticModel model, MemberFacts facts)
    {
        var symbol = model.GetSymbolInfo(name).Symbol;

        if (symbol is not (IMethodSymbol or IPropertySymbol or IFieldSymbol) || name.Ancestors().OfType<AttributeSyntax>().Any())
        {
            return;
        }

        if (symbol.IsStatic && symbol.ContainingType is { } owner)
        {
            facts.Calls.Add(CreateStaticStartId(owner));
        }

        foreach (var member in ListRunMembers(symbol))
        {
            facts.Calls.Add(FindInvocation(name) is { } invocation ? NullArguments.CreateCallId(member, invocation.ArgumentList, model) : SymbolIds.CreateId(member));
        }
    }

    private static ArgumentListSyntax? FindArguments(SyntaxNode node)
    {
        return node switch
        {
            BaseObjectCreationExpressionSyntax creation => creation.ArgumentList,
            ConstructorInitializerSyntax initializer => initializer.ArgumentList,
            PrimaryConstructorBaseTypeSyntax baseType => baseType.ArgumentList,
            _ => null,
        };
    }

    private static InvocationExpressionSyntax? FindInvocation(SimpleNameSyntax name)
    {
        var callee = name.Parent is MemberAccessExpressionSyntax or MemberBindingExpressionSyntax ? name.Parent : name;

        return callee.Parent is InvocationExpressionSyntax invocation && invocation.Expression == callee ? invocation : null;
    }

    private static IEnumerable<IMethodSymbol> ListRunMembers(ISymbol symbol)
    {
        return symbol switch
        {
            IMethodSymbol { MethodKind: not MethodKind.DelegateInvoke } method => [method],
            IPropertySymbol property => new[] { property.GetMethod, property.SetMethod }.OfType<IMethodSymbol>(),
            _ => [],
        };
    }

    private static void AddTouch(TestTouch? touch, MemberFacts facts)
    {
        if (touch is not null)
        {
            facts.Touches.Add(touch);
        }
    }

    private static IMethodSymbol? FindMethod(SyntaxNode node, SemanticModel model)
    {
        var symbolInfo = model.GetSymbolInfo(node);

        return symbolInfo.Symbol as IMethodSymbol ?? symbolInfo.CandidateSymbols.OfType<IMethodSymbol>().FirstOrDefault();
    }
}
