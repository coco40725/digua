using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一份 Compilation 要用的入口規則，排前面的先認；一個 method 只取第一個認得它的規則。</summary>
public static class EntrypointRules
{
    public static IReadOnlyList<IEntrypointRule> Create(HotChocolateRoots hotChocolateRoots, MinimalApiRoutes minimalApiRoutes, string conventionalTemplate)
    {
        return
        [
            new HotChocolateResolverRule(hotChocolateRoots),
            new MainMethodRule(),
            new BackgroundServiceRule(),
            new ControllerActionRule(conventionalTemplate),
            minimalApiRoutes,
        ];
    }

    public static EntrypointEntry? FindEntrypoint(IReadOnlyList<IEntrypointRule> rules, IMethodSymbol method)
    {
        foreach (var rule in rules)
        {
            var entrypoint = rule.FindEntrypoint(method);

            if (entrypoint is not null)
            {
                return entrypoint;
            }
        }

        return null;
    }
}
