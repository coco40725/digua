using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>BackgroundService 子類別覆寫的 ExecuteAsync 是背景工作入口。</summary>
public sealed class BackgroundServiceRule : IEntrypointRule
{
    public EntrypointEntry? FindEntrypoint(IMethodSymbol method)
    {
        var isExecuteOverride = method.Name == "ExecuteAsync" && method.IsOverride;
        var isBackgroundWork = isExecuteOverride && SymbolTraits.EnumerateBaseTypes(method.ContainingType).Any(baseType => baseType.Name == "BackgroundService");

        return isBackgroundWork ? new EntrypointEntry(EntrypointKind.Job, method.ContainingType.Name) : null;
    }
}
