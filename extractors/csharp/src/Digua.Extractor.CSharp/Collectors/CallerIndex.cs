using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>repo 原始檔裡誰呼叫了某個方法：第一次用到時依方法名建索引，之後才逐一解析符號。</summary>
public sealed class CallerIndex(IReadOnlyList<Compilation> compilations, string repositoryRoot)
{
    private readonly Dictionary<SyntaxTree, Compilation> compilationsByTree = compilations
        .SelectMany(compilation => compilation.SyntaxTrees.Select(tree => (tree, compilation)))
        .GroupBy(pair => pair.tree)
        .ToDictionary(group => group.Key, group => group.First().compilation);

    private Dictionary<string, List<InvocationExpressionSyntax>>? invocationsByName;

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
