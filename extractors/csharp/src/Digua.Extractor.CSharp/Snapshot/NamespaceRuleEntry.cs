namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一條相依規則換成 repo 裡實際有的 namespace：哪些 namespace 的型別，不能用或只能用哪些 namespace 的型別。</summary>
public sealed record NamespaceRuleEntry(NamespaceRuleMode Mode, IReadOnlyList<string> From, IReadOnlyList<string> To);
