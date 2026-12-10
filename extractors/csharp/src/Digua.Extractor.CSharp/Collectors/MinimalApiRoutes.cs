using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>ASP.NET Minimal API 的端點：app.MapGet("/path", handler)，路徑含 MapGroup 的前綴。</summary>
public sealed class MinimalApiRoutes : IEntrypointRule
{
    private const int MaxPrefixDepth = 8;

    private static readonly Dictionary<string, string> VerbsByMapMethod = new(StringComparer.Ordinal)
    {
        ["MapGet"] = "GET",
        ["MapPost"] = "POST",
        ["MapPut"] = "PUT",
        ["MapDelete"] = "DELETE",
        ["MapPatch"] = "PATCH",
    };

    private readonly Dictionary<SyntaxNode, EntrypointEntry> entrypointsByHandler = [];
    private readonly Dictionary<string, EntrypointEntry> entrypointsByMethod = new(StringComparer.Ordinal);

    public static MinimalApiRoutes Collect(Compilation compilation)
    {
        var routes = new MinimalApiRoutes();

        foreach (var tree in compilation.SyntaxTrees)
        {
            var model = compilation.GetSemanticModel(tree);

            foreach (var invocation in tree.GetRoot().DescendantNodes().OfType<InvocationExpressionSyntax>().Where(IsEndpointMapping))
            {
                routes.AddEndpoint(invocation, model);
            }
        }

        return routes;
    }

    public static bool IsEndpointHandler(SyntaxNode node)
    {
        return node is AnonymousFunctionExpressionSyntax { Parent: ArgumentSyntax { Parent: ArgumentListSyntax { Parent: InvocationExpressionSyntax invocation } } handlerArgument }
            && IsEndpointMapping(invocation)
            && invocation.ArgumentList.Arguments.IndexOf(handlerArgument) == 1;
    }

    public EntrypointEntry? FindHandlerEntrypoint(SyntaxNode handler) => entrypointsByHandler.GetValueOrDefault(handler);

    public EntrypointEntry? FindEntrypoint(IMethodSymbol method) => entrypointsByMethod.GetValueOrDefault(method.OriginalDefinition.ToDisplayString());

    private static bool IsEndpointMapping(InvocationExpressionSyntax invocation)
    {
        return invocation.ArgumentList.Arguments.Count >= 2 && VerbsByMapMethod.ContainsKey(ResolverLambdas.ReadInvokedName(invocation));
    }

    private void AddEndpoint(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var verb = VerbsByMapMethod[ResolverLambdas.ReadInvokedName(invocation)];
        var receiver = (invocation.Expression as MemberAccessExpressionSyntax)?.Expression;
        var template = ReadTemplate(invocation.ArgumentList.Arguments[0].Expression, model);
        var route = CombinePaths(FindPrefix(receiver, model, 0), template);
        var entrypoint = new EntrypointEntry(EntrypointKind.Http, $"{verb} {route}");
        var handler = invocation.ArgumentList.Arguments[1].Expression;

        if (handler is AnonymousFunctionExpressionSyntax)
        {
            entrypointsByHandler[handler] = entrypoint;

            return;
        }

        var symbolInfo = model.GetSymbolInfo(handler);

        if ((symbolInfo.Symbol ?? symbolInfo.CandidateSymbols.FirstOrDefault()) is IMethodSymbol method)
        {
            entrypointsByMethod[method.OriginalDefinition.ToDisplayString()] = entrypoint;
        }
    }

    private static string FindPrefix(ExpressionSyntax? receiver, SemanticModel model, int depth)
    {
        if (receiver is null || depth >= MaxPrefixDepth)
        {
            return string.Empty;
        }

        if (receiver is InvocationExpressionSyntax { ArgumentList.Arguments.Count: > 0 } call && ResolverLambdas.ReadInvokedName(call) == "MapGroup")
        {
            var outerReceiver = (call.Expression as MemberAccessExpressionSyntax)?.Expression;

            return CombinePaths(FindPrefix(outerReceiver, model, depth + 1), ReadTemplate(call.ArgumentList.Arguments[0].Expression, model));
        }

        var initializer = FindLocalInitializer(receiver, model);

        return initializer is null ? string.Empty : FindPrefix(initializer, model, depth + 1);
    }

    private static ExpressionSyntax? FindLocalInitializer(ExpressionSyntax receiver, SemanticModel model)
    {
        var symbol = model.GetSymbolInfo(receiver).Symbol;
        var declarator = symbol?.DeclaringSyntaxReferences.Select(reference => reference.GetSyntax()).OfType<VariableDeclaratorSyntax>().FirstOrDefault();

        return declarator?.Initializer?.Value;
    }

    private static string ReadTemplate(ExpressionSyntax expression, SemanticModel model)
    {
        return model.GetConstantValue(expression).Value as string ?? "*";
    }

    private static string CombinePaths(string prefix, string template)
    {
        var trimmedPrefix = prefix.Trim('/');
        var trimmedTemplate = template.Trim('/');
        var segments = new[] { trimmedPrefix, trimmedTemplate }.Where(segment => segment.Length > 0);

        return "/" + string.Join('/', segments);
    }
}
