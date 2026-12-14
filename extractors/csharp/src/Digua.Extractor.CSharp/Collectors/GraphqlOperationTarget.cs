namespace Digua.Extractor.CSharp.Collectors;

/// <summary>GraphQL 文件裡的一個 operation：種類、根欄位，和含根欄位的巢狀欄位路徑（例如 report.rows.keys）。</summary>
public sealed record GraphqlOperationTarget(string Operation, IReadOnlyList<string> RootFields, IReadOnlyList<string> NestedFields);
