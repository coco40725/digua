using System.Collections.Immutable;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>還原 SQL 時目前的位置：已經往下追了幾層，以及這一層的參數在呼叫端還原成什麼字串。</summary>
public sealed record SqlFrame(int Depth, ImmutableDictionary<IParameterSymbol, string> Bindings)
{
    private const int MaxDepth = 16;

    public static SqlFrame Start { get; } = new(0, ImmutableDictionary.Create<IParameterSymbol, string>(SymbolEqualityComparer.Default));

    public bool IsExhausted => Depth > MaxDepth;

    public SqlFrame Deeper() => this with { Depth = Depth + 1 };

    public string? FindBinding(IParameterSymbol parameter) => Bindings.GetValueOrDefault(parameter.OriginalDefinition);
}
