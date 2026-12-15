using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>讀出來的一條相依規則：哪些 namespace 不能用或只能用哪些 namespace，說明取 Because 的文字。</summary>
public sealed record RuleReading(NamespaceRuleMode Mode, NamespaceSelection From, NamespaceSelection To, string? Comment);
