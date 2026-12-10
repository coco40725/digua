using System.Collections.Immutable;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>推算字串時目前的位置：參數綁到呼叫端的哪個引數、已經往下推了幾層、往呼叫端追了幾層。</summary>
public sealed record EvaluationFrame(ImmutableDictionary<IParameterSymbol, ParameterBinding> Bindings, int Depth, int CallerHops)
{
    public static EvaluationFrame Start { get; } = new(ImmutableDictionary.Create<IParameterSymbol, ParameterBinding>(SymbolEqualityComparer.Default), 0, 0);

    public EvaluationFrame Deeper() => this with { Depth = Depth + 1 };

    public EvaluationFrame Unbound() => this with { Bindings = Start.Bindings };
}
