using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>Controller 的 public action 是 HTTP 入口；路由取 attribute，沒有就套 MVC 的慣例路由。</summary>
public sealed class ControllerActionRule(string conventionalTemplate) : IEntrypointRule
{
    private static readonly string[] HttpVerbs = ["Get", "Post", "Put", "Delete", "Patch", "Head", "Options"];

    public EntrypointEntry? FindEntrypoint(IMethodSymbol method)
    {
        return IsControllerAction(method) ? new EntrypointEntry(EntrypointKind.Http, ResolveHttpRoute(method)) : null;
    }

    private static bool IsControllerAction(IMethodSymbol method)
    {
        var isPublicAction = method.MethodKind == MethodKind.Ordinary && method.DeclaredAccessibility == Accessibility.Public && !method.IsStatic;
        var isController = SymbolTraits.EnumerateBaseTypes(method.ContainingType).Any(baseType => baseType.Name is "ControllerBase" or "Controller")
            || SymbolTraits.HasAttribute(method.ContainingType, "ApiControllerAttribute");

        return isPublicAction && isController && !SymbolTraits.HasAttribute(method, "NonActionAttribute");
    }

    private string ResolveHttpRoute(IMethodSymbol method)
    {
        var verbAttribute = method.GetAttributes().FirstOrDefault(attribute => FindHttpVerb(attribute) is not null);
        var verb = verbAttribute is null ? "ANY" : FindHttpVerb(verbAttribute)!.ToUpperInvariant();
        var methodTemplate = ReadTemplate(verbAttribute);
        var classTemplate = ReadTemplate(method.ContainingType.GetAttributes().FirstOrDefault(attribute => attribute.AttributeClass?.Name == "RouteAttribute"));
        var template = CombineTemplates(classTemplate, methodTemplate);

        var controllerName = method.ContainingType.Name.Replace("Controller", string.Empty, StringComparison.Ordinal);
        var actionName = ConventionalRoutes.TrimActionName(method.Name);

        if (template.Length == 0)
        {
            return $"{verb} {ConventionalRoutes.RenderRoute(conventionalTemplate, controllerName, actionName)}";
        }

        var route = template.Replace("[controller]", controllerName, StringComparison.OrdinalIgnoreCase).Replace("[action]", actionName, StringComparison.OrdinalIgnoreCase);

        return $"{verb} /{route.TrimStart('/')}";
    }

    private static string? FindHttpVerb(AttributeData attribute)
    {
        var attributeName = attribute.AttributeClass?.Name ?? string.Empty;

        return HttpVerbs.FirstOrDefault(verb => attributeName == $"Http{verb}Attribute");
    }

    private static string ReadTemplate(AttributeData? attribute)
    {
        var firstArgument = attribute?.ConstructorArguments.FirstOrDefault();

        return firstArgument?.Value as string ?? string.Empty;
    }

    private static string CombineTemplates(string classTemplate, string methodTemplate)
    {
        if (methodTemplate.StartsWith('/') || classTemplate.Length == 0)
        {
            return methodTemplate;
        }

        return methodTemplate.Length == 0 ? classTemplate : $"{classTemplate.TrimEnd('/')}/{methodTemplate}";
    }
}
