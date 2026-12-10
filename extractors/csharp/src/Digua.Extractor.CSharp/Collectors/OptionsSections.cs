using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>options 類別綁到哪一段設定：認 Configure&lt;T&gt;(x.GetSection("段")) 與 BindConfiguration("段")，段名要是常數。</summary>
public sealed class OptionsSections
{
    private const string ConfigureMethod = "Configure";
    private const string BindConfigurationMethod = "BindConfiguration";
    private const string GetSectionMethod = "GetSection";

    private readonly Dictionary<string, string> sectionsByType = new(StringComparer.Ordinal);

    public static OptionsSections Collect(IEnumerable<Compilation> compilations)
    {
        var sections = new OptionsSections();

        foreach (var compilation in compilations)
        {
            sections.CollectCompilation(compilation);
        }

        return sections;
    }

    public string? FindSection(ITypeSymbol type) => sectionsByType.GetValueOrDefault(type.OriginalDefinition.ToDisplayString());

    private static string? FindBoundType(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var method = model.GetSymbolInfo(invocation).Symbol as IMethodSymbol;

        if (ResolverLambdas.ReadInvokedName(invocation) == ConfigureMethod)
        {
            return method?.TypeArguments.FirstOrDefault()?.ToDisplayString();
        }

        var receiver = (invocation.Expression as MemberAccessExpressionSyntax)?.Expression;
        var receiverType = receiver is null ? null : model.GetTypeInfo(receiver).Type as INamedTypeSymbol;

        return receiverType?.TypeArguments.FirstOrDefault()?.ToDisplayString();
    }

    private static ExpressionSyntax? FindSectionArgument(InvocationExpressionSyntax invocation)
    {
        var firstArgument = invocation.ArgumentList.Arguments.FirstOrDefault()?.Expression;

        if (ResolverLambdas.ReadInvokedName(invocation) == BindConfigurationMethod)
        {
            return firstArgument;
        }

        return firstArgument is InvocationExpressionSyntax getSection && ResolverLambdas.ReadInvokedName(getSection) == GetSectionMethod
            ? getSection.ArgumentList.Arguments.FirstOrDefault()?.Expression
            : null;
    }

    private void CollectCompilation(Compilation compilation)
    {
        foreach (var tree in compilation.SyntaxTrees)
        {
            var model = compilation.GetSemanticModel(tree);
            var invocations = tree.GetRoot().DescendantNodes().OfType<InvocationExpressionSyntax>()
                .Where(invocation => ResolverLambdas.ReadInvokedName(invocation) is ConfigureMethod or BindConfigurationMethod);

            foreach (var invocation in invocations)
            {
                AddInvocation(invocation, model);
            }
        }
    }

    private void AddInvocation(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var sectionArgument = FindSectionArgument(invocation);
        var section = sectionArgument is null ? null : model.GetConstantValue(sectionArgument).Value as string;
        var boundType = section is null ? null : FindBoundType(invocation, model);

        if (boundType is not null && section is not null)
        {
            sectionsByType[boundType] = section;
        }
    }
}
