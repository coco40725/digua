using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>MVC 的慣例路由：MapControllerRoute 的範本，沒有就用 {controller=Home}/{action=Index}/{id?}。</summary>
public static class ConventionalRoutes
{
    public const string DefaultTemplate = "{controller=Home}/{action=Index}/{id?}";

    private const string AsyncSuffix = "Async";

    public static string FindTemplate(Compilation compilation)
    {
        foreach (var tree in compilation.SyntaxTrees)
        {
            var template = tree.GetRoot().DescendantNodes().OfType<InvocationExpressionSyntax>()
                .Where(invocation => ResolverLambdas.ReadInvokedName(invocation) == "MapControllerRoute" && invocation.ArgumentList.Arguments.Count >= 2)
                .Select(invocation => compilation.GetSemanticModel(tree).GetConstantValue(invocation.ArgumentList.Arguments[1].Expression).Value as string)
                .FirstOrDefault(value => value is not null);

            if (template is not null)
            {
                return template;
            }
        }

        return DefaultTemplate;
    }

    public static string RenderRoute(string template, string controllerName, string actionName)
    {
        var segments = template.Split('/', StringSplitOptions.RemoveEmptyEntries)
            .Where(segment => !segment.EndsWith("?}", StringComparison.Ordinal))
            .Select(segment => RenderSegment(segment, controllerName, actionName));

        return "/" + string.Join('/', segments);
    }

    public static string TrimActionName(string methodName)
    {
        var hasSuffix = methodName.Length > AsyncSuffix.Length && methodName.EndsWith(AsyncSuffix, StringComparison.Ordinal);

        return hasSuffix ? methodName[..^AsyncSuffix.Length] : methodName;
    }

    private static string RenderSegment(string segment, string controllerName, string actionName)
    {
        if (segment.StartsWith("{controller", StringComparison.Ordinal))
        {
            return controllerName;
        }

        return segment.StartsWith("{action", StringComparison.Ordinal) ? actionName : segment;
    }
}
