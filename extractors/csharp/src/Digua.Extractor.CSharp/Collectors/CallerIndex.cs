using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>repo 原始檔裡誰呼叫了某個方法或建構子：第一次用到時依名字建索引，之後才逐一解析符號。</summary>
public sealed class CallerIndex(IReadOnlyList<Compilation> compilations, string repositoryRoot)
{
    private readonly Dictionary<SyntaxTree, Compilation> compilationsByTree = compilations
        .SelectMany(compilation => compilation.SyntaxTrees.Select(tree => (tree, compilation)))
        .GroupBy(pair => pair.tree)
        .ToDictionary(group => group.Key, group => group.First().compilation);

    private Dictionary<string, List<InvocationExpressionSyntax>>? invocationsByName;
    private Dictionary<string, List<SyntaxNode>>? constructionsByTypeName;

    public SemanticModel? FindModel(SyntaxTree tree) => compilationsByTree.TryGetValue(tree, out var compilation) ? compilation.GetSemanticModel(tree) : null;

    public IEnumerable<IInvocationOperation> ListCalls(IMethodSymbol method)
    {
        var target = method.OriginalDefinition;
        var candidates = LoadInvocations().GetValueOrDefault(method.Name) ?? [];

        foreach (var invocation in candidates)
        {
            var model = FindModel(invocation.SyntaxTree);

            if (model?.GetOperation(invocation) is IInvocationOperation call && IsSameMethod(call.TargetMethod.OriginalDefinition, target))
            {
                yield return call;
            }
        }
    }

    /// <summary>呼叫某個方法的地方；建構子是 new、base(...)、this(...) 的地方。</summary>
    public IEnumerable<IOperation> ListCallSites(IMethodSymbol method)
    {
        return method.MethodKind == MethodKind.Constructor ? ListConstructions(method) : ListCalls(method);
    }

    private static string ReadConstructedName(SyntaxNode node)
    {
        var typeName = (node as ObjectCreationExpressionSyntax)?.Type;

        while (typeName is QualifiedNameSyntax qualified)
        {
            typeName = qualified.Right;
        }

        return (typeName as SimpleNameSyntax)?.Identifier.ValueText ?? string.Empty;
    }

    private IEnumerable<IOperation> ListConstructions(IMethodSymbol constructor)
    {
        var target = constructor.OriginalDefinition;
        var index = LoadConstructions();
        var candidates = (index.GetValueOrDefault(constructor.ContainingType.Name) ?? []).Concat(index.GetValueOrDefault(string.Empty) ?? []);

        foreach (var node in candidates)
        {
            var site = FindModel(node.SyntaxTree)?.GetOperation(node);
            var called = site switch
            {
                IObjectCreationOperation creation => creation.Constructor,
                IInvocationOperation invocation => invocation.TargetMethod,
                _ => null,
            };

            if (called is not null && IsSameMethod(called.OriginalDefinition, target))
            {
                yield return site!;
            }
        }
    }

    private Dictionary<string, List<SyntaxNode>> LoadConstructions()
    {
        constructionsByTypeName ??= compilationsByTree.Keys
            .Where(tree => CompilationWalker.IsRepositorySource(repositoryRoot, tree.FilePath))
            .SelectMany(tree => tree.GetRoot().DescendantNodes().Where(node => node is BaseObjectCreationExpressionSyntax or ConstructorInitializerSyntax))
            .GroupBy(ReadConstructedName)
            .ToDictionary(group => group.Key, group => group.ToList(), StringComparer.Ordinal);

        return constructionsByTypeName;
    }

    private static bool IsSameMethod(IMethodSymbol candidate, IMethodSymbol target)
    {
        return SymbolEqualityComparer.Default.Equals(candidate, target) || candidate.ToDisplayString() == target.ToDisplayString();
    }

    private Dictionary<string, List<InvocationExpressionSyntax>> LoadInvocations()
    {
        invocationsByName ??= compilationsByTree.Keys
            .Where(tree => CompilationWalker.IsRepositorySource(repositoryRoot, tree.FilePath))
            .SelectMany(tree => tree.GetRoot().DescendantNodes().OfType<InvocationExpressionSyntax>())
            .GroupBy(ResolverLambdas.ReadInvokedName)
            .ToDictionary(group => group.Key, group => group.ToList(), StringComparer.Ordinal);

        return invocationsByName;
    }
}
