using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一種框架認入口的規則：認得這個 method 就回它的入口，不認得回 null。</summary>
public interface IEntrypointRule
{
    EntrypointEntry? FindEntrypoint(IMethodSymbol method);
}
