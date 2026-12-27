using System.Collections.Immutable;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>還原 SQL 時目前的位置：往下追了幾層、往呼叫端追了幾層、參數是不是由某一個呼叫端代入的，代入的字串和布林值，以及只看哪一個 new。</summary>
public sealed record SqlFrame(int Depth, int Hops, bool IsBound, ImmutableDictionary<IParameterSymbol, SqlValues?> Bindings, ImmutableDictionary<IParameterSymbol, bool> Flags, HeldConstructions? Constructions = null)
{
    private const int MaxDepth = 32;
    private const int MaxHops = 3;

    public static SqlFrame Start { get; } = new(
        0,
        0,
        false,
        ImmutableDictionary.Create<IParameterSymbol, SqlValues?>(SymbolEqualityComparer.Default),
        ImmutableDictionary.Create<IParameterSymbol, bool>(SymbolEqualityComparer.Default));

    public bool IsExhausted => Depth > MaxDepth;

    public bool CanClimb => !IsBound && Hops < MaxHops;

    public SqlFrame Deeper() => this with { Depth = Depth + 1 };

    public SqlFrame Unbound() => this with { IsBound = false, Bindings = Start.Bindings, Flags = Start.Flags };

    public SqlFrame Climbed() => Unbound() with { Hops = Hops + 1 };

    public SqlFrame Bind(IParameterSymbol parameter, SqlValues? value) => this with { Bindings = Bindings.SetItem(parameter.OriginalDefinition, value) };

    public bool HasBinding(IParameterSymbol parameter) => Bindings.ContainsKey(parameter.OriginalDefinition);

    public SqlValues? FindBinding(IParameterSymbol parameter) => Bindings.GetValueOrDefault(parameter.OriginalDefinition);

    public bool? FindFlag(IParameterSymbol parameter) => Flags.TryGetValue(parameter.OriginalDefinition, out var flag) ? flag : null;
}
