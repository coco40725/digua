using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>static 的 Main，以及 top-level statements 產生的進入點。</summary>
public sealed class MainMethodRule : IEntrypointRule
{
    public EntrypointEntry? FindEntrypoint(IMethodSymbol method)
    {
        var isMain = method.Name is "Main" or WellKnownMemberNames.TopLevelStatementsEntryPointMethodName && method.IsStatic;

        return isMain ? new EntrypointEntry(EntrypointKind.Main, method.ContainingAssembly.Name) : null;
    }
}
