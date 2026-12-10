using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>參數在這次呼叫拿到的引數，以及推算那個引數時要用的位置。</summary>
public sealed record ParameterBinding(IOperation Argument, EvaluationFrame CallerFrame);
