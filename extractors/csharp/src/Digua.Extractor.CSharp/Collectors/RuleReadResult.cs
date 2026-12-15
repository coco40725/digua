namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一條串接讀完的結果：讀出規則，或讀不出方向並附原因。不是相依規則的串接不會有結果。</summary>
public sealed record RuleReadResult(RuleReading? Rule, string? SkipReason)
{
    public static RuleReadResult Read(RuleReading rule) => new(rule, null);

    public static RuleReadResult Skip(string reason) => new(null, reason);
}
