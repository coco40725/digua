using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>repo 裡每個成員和型別的程式放在哪、某個型別建立後介面方法會跑到哪個實作；第一次用到才讀內容。</summary>
public sealed class ProgramMembers
{
    private readonly Dictionary<string, List<(SyntaxNode Scope, Compilation Compilation)>> scopesById = new(StringComparer.Ordinal);
    private readonly Dictionary<string, INamedTypeSymbol> typesById = new(StringComparer.Ordinal);
    private readonly Dictionary<string, MemberFacts> factsById = new(StringComparer.Ordinal);
    private readonly Dictionary<string, IReadOnlyDictionary<string, string>> implementationsByType = new(StringComparer.Ordinal);
    private readonly Dictionary<SyntaxTree, SemanticModel> modelsByTree = [];
    private readonly Dictionary<string, IReadOnlySet<string>> testedParametersById = new(StringComparer.Ordinal);

    public static ProgramMembers Collect(CompiledRepository repository)
    {
        var members = new ProgramMembers();

        foreach (var compilation in repository.Compilations)
        {
            foreach (var tree in compilation.SyntaxTrees.Where(tree => CompilationWalker.IsRepositorySource(repository.RepositoryRoot, tree.FilePath)))
            {
                members.CollectTree(tree, compilation);
            }
        }

        return members;
    }

    public INamedTypeSymbol? FindType(string typeId) => typesById.GetValueOrDefault(typeId);

    public MemberFacts GetFacts(string id)
    {
        if (factsById.TryGetValue(id, out var known))
        {
            return known;
        }

        var facts = new MemberFacts();

        foreach (var (scope, compilation) in scopesById.GetValueOrDefault(NullArguments.GetMemberId(id)) ?? [])
        {
            MemberFactsReader.ReadScope(scope, GetModel(scope.SyntaxTree, compilation), id, facts);
        }

        factsById[id] = facts;

        return facts;
    }

    public string NormalizeCall(string callId)
    {
        var memberId = NullArguments.GetMemberId(callId);

        if (memberId == callId)
        {
            return callId;
        }

        if (!testedParametersById.TryGetValue(memberId, out var testedParameters))
        {
            testedParameters = (scopesById.GetValueOrDefault(memberId) ?? []).SelectMany(entry => NullArguments.ListTestedParameters(entry.Scope)).ToHashSet(StringComparer.Ordinal);
            testedParametersById[memberId] = testedParameters;
        }

        return NullArguments.KeepParameters(callId, testedParameters);
    }

    private SemanticModel GetModel(SyntaxTree tree, Compilation compilation)
    {
        if (!modelsByTree.TryGetValue(tree, out var model))
        {
            model = compilation.GetSemanticModel(tree);
            modelsByTree[tree] = model;
        }

        return model;
    }

    private void CollectTree(SyntaxTree tree, Compilation compilation)
    {
        var model = compilation.GetSemanticModel(tree);

        foreach (var node in tree.GetRoot().DescendantNodes())
        {
            switch (node)
            {
                case TypeDeclarationSyntax type when model.GetDeclaredSymbol(type) is INamedTypeSymbol symbol:
                    CollectType(type, symbol, compilation);
                    break;
                case BaseMethodDeclarationSyntax or AccessorDeclarationSyntax when model.GetDeclaredSymbol(node) is IMethodSymbol method:
                    AddScope(SymbolIds.CreateId(method), node, compilation);
                    break;
                case PropertyDeclarationSyntax { ExpressionBody: { } body } property when model.GetDeclaredSymbol(property) is IPropertySymbol { GetMethod: { } getter }:
                    AddScope(SymbolIds.CreateId(getter), body, compilation);
                    break;
            }
        }
    }

    private void CollectType(TypeDeclarationSyntax declaration, INamedTypeSymbol type, Compilation compilation)
    {
        var typeId = SymbolIds.CreateId(type);

        typesById.TryAdd(typeId, type);

        foreach (var member in declaration.Members.Where(member => member is FieldDeclarationSyntax or PropertyDeclarationSyntax))
        {
            var ownerId = member.Modifiers.Any(SyntaxKind.StaticKeyword) ? MemberFactsReader.CreateStaticStartId(type) : typeId;

            foreach (var initializer in ListInitializers(member))
            {
                AddScope(ownerId, initializer, compilation);
            }
        }

        foreach (var baseType in declaration.BaseList?.Types.OfType<PrimaryConstructorBaseTypeSyntax>() ?? [])
        {
            AddScope(typeId, baseType, compilation);
        }
    }

    private static IEnumerable<SyntaxNode> ListInitializers(MemberDeclarationSyntax member)
    {
        return member switch
        {
            FieldDeclarationSyntax field => field.Declaration.Variables.Select(variable => variable.Initializer).OfType<SyntaxNode>(),
            PropertyDeclarationSyntax { Initializer: { } initializer } => [initializer],
            _ => [],
        };
    }

    private void AddScope(string id, SyntaxNode scope, Compilation compilation)
    {
        if (!scopesById.TryGetValue(id, out var scopes))
        {
            scopes = [];
            scopesById[id] = scopes;
        }

        scopes.Add((scope, compilation));
    }

    public IReadOnlyDictionary<string, string> GetImplementations(string typeId)
    {
        if (implementationsByType.TryGetValue(typeId, out var known))
        {
            return known;
        }

        var implementations = typesById.TryGetValue(typeId, out var type) ? MapImplementations(type) : new Dictionary<string, string>();

        implementationsByType[typeId] = implementations;

        return implementations;
    }

    private static Dictionary<string, string> MapImplementations(INamedTypeSymbol type)
    {
        var implementations = new Dictionary<string, string>(StringComparer.Ordinal);

        for (var current = type; current is not null; current = current.BaseType)
        {
            foreach (var method in current.GetMembers().OfType<IMethodSymbol>().Where(method => method.IsOverride))
            {
                AddOverrides(method, implementations);
            }
        }

        foreach (var contractMethod in type.AllInterfaces.SelectMany(contract => contract.GetMembers().OfType<IMethodSymbol>()))
        {
            if (type.FindImplementationForInterfaceMember(contractMethod) is { } implementation)
            {
                var implementationId = SymbolIds.CreateId(implementation);

                implementations.TryAdd(SymbolIds.CreateId(contractMethod), implementations.GetValueOrDefault(implementationId, implementationId));
            }
        }

        return implementations;
    }

    private static void AddOverrides(IMethodSymbol method, Dictionary<string, string> implementations)
    {
        var implementationId = SymbolIds.CreateId(method);

        for (var overridden = method.OverriddenMethod; overridden is not null; overridden = overridden.OverriddenMethod)
        {
            implementations.TryAdd(SymbolIds.CreateId(overridden), implementationId);
        }
    }
}
