namespace Digua.Extractor.CSharp.Collectors;

/// <summary>selection set 裡的一項：欄位（Name 是欄位名，Children 是子欄位）、fragment spread（Name 是 fragment 名）或 inline fragment。</summary>
public sealed record GraphqlSelection(GraphqlSelectionKind Kind, string Name, bool HasArguments, IReadOnlyList<GraphqlSelection> Children);
