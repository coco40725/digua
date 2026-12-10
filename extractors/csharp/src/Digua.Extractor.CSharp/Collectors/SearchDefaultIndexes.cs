using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>搜尋引擎 client 設定裡 DefaultIndex 給的常數，依 SDK 命名空間記；同一個 SDK 出現兩個不同的值就不用。</summary>
public sealed class SearchDefaultIndexes
{
    private const string DefaultIndexMethod = "DefaultIndex";

    private readonly Dictionary<string, string?> defaultIndexBySdk = new(StringComparer.Ordinal);

    public static SearchDefaultIndexes Collect(IEnumerable<Compilation> compilations)
    {
        var defaultIndexes = new SearchDefaultIndexes();

        foreach (var compilation in compilations)
        {
            defaultIndexes.CollectCompilation(compilation);
        }

        return defaultIndexes;
    }

    public string? FindDefaultIndex(string sdkNamespace) => defaultIndexBySdk.GetValueOrDefault(sdkNamespace);

    private void CollectCompilation(Compilation compilation)
    {
        foreach (var tree in compilation.SyntaxTrees)
        {
            var model = compilation.GetSemanticModel(tree);
            var invocations = tree.GetRoot().DescendantNodes().OfType<InvocationExpressionSyntax>().Where(invocation => ResolverLambdas.ReadInvokedName(invocation) == DefaultIndexMethod);

            foreach (var invocation in invocations)
            {
                AddInvocation(invocation, model);
            }
        }
    }

    private void AddInvocation(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var sdkNamespace = (model.GetSymbolInfo(invocation).Symbol as IMethodSymbol)?.ContainingType.ContainingNamespace?.ToDisplayString();
        var firstArgument = invocation.ArgumentList.Arguments.FirstOrDefault()?.Expression;
        var index = firstArgument is null ? null : model.GetConstantValue(firstArgument).Value as string;

        if (sdkNamespace is null || index is null || !ExternalSdkCalls.SearchNamespaces.Contains(sdkNamespace))
        {
            return;
        }

        defaultIndexBySdk[sdkNamespace] = defaultIndexBySdk.TryGetValue(sdkNamespace, out var known) && known != index ? null : index;
    }
}
