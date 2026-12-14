namespace Digua.Extractor.CSharp.Collectors;

/// <summary>GraphQL 文件的一個定義：operation（Operation 是 query、mutation、subscription）或 fragment（Operation 是 null，Name 是 fragment 名）。</summary>
public sealed record GraphqlDefinition(string? Operation, string Name, IReadOnlyList<GraphqlSelection> Selections);
