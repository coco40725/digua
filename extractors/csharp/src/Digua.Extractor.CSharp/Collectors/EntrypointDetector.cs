using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>判斷一個 method 是不是入口：Controller action、Main（含 top-level statements）、背景工作。</summary>
public static class EntrypointDetector
{
    private static readonly string[] HttpVerbs = ["Get", "Post", "Put", "Delete", "Patch", "Head", "Options"];

    public static EntrypointEntry? FindEntrypoint(IMethodSymbol method, string conventionalTemplate)
    {
        if (method.Name is "Main" or WellKnownMemberNames.TopLevelStatementsEntryPointMethodName && method.IsStatic)
        {
            return new EntrypointEntry(EntrypointKind.Main, method.ContainingAssembly.Name);
        }

        if (IsBackgroundWork(method))
        {
            return new EntrypointEntry(EntrypointKind.Job, method.ContainingType.Name);
        }

        if (IsControllerAction(method))
        {
            return new EntrypointEntry(EntrypointKind.Http, ResolveHttpRoute(method, conventionalTemplate));
        }

        return null;
    }

    public static bool IsGraphType(INamedTypeSymbol? type)
    {
        return EnumerateBaseTypes(type).Any(baseType => baseType.Name.EndsWith("GraphType", StringComparison.Ordinal));
    }

    private static bool IsBackgroundWork(IMethodSymbol method)
    {
        var isExecuteOverride = method.Name == "ExecuteAsync" && method.IsOverride;

        return isExecuteOverride && EnumerateBaseTypes(method.ContainingType).Any(baseType => baseType.Name == "BackgroundService");
    }

    private static bool IsControllerAction(IMethodSymbol method)
    {
        var isPublicAction = method.MethodKind == MethodKind.Ordinary && method.DeclaredAccessibility == Accessibility.Public && !method.IsStatic;
        var isController = EnumerateBaseTypes(method.ContainingType).Any(baseType => baseType.Name is "ControllerBase" or "Controller")
            || HasAttribute(method.ContainingType, "ApiControllerAttribute");

        return isPublicAction && isController && !HasAttribute(method, "NonActionAttribute");
    }

    private static string ResolveHttpRoute(IMethodSymbol method, string conventionalTemplate)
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

    private static bool HasAttribute(ISymbol symbol, string attributeName)
    {
        return symbol.GetAttributes().Any(attribute => attribute.AttributeClass?.Name == attributeName);
    }

    private static IEnumerable<INamedTypeSymbol> EnumerateBaseTypes(INamedTypeSymbol? type)
    {
        for (var current = type?.BaseType; current is not null; current = current.BaseType)
        {
            yield return current;
        }
    }
}
