namespace Digua.Extractor.CSharp.Tests.Specs.BoundaryRules;

[Collection(ArchitectureRulesSnapshotCollection.Name)]
[Trait("Feature", "相依規則")]
[Trait("Rule", "C# 的規則讀不懂時，會列出來並寫原因")]
public sealed class UnreadableRules(ArchitectureRulesSnapshot snapshot)
{
    private const string EngineRules = "Shop.ArchTests/EngineRules.cs";
    private const string PostbackRules = "Shop.ArchTests/PostbackRules.cs";

    [Theory(DisplayName = "範圍不是常數，或用名稱結尾篩選，三條規則都列為略過並附原因")]
    [InlineData(EngineRules, "EngineRules.NamespaceFromAnArray_IsSkipped: an argument is not a constant")]
    [InlineData(EngineRules, "EngineRules.NameFilter_IsSkipped: filters types by HaveNameEndingWith")]
    [InlineData(PostbackRules, "PostbackRules.Forbid: an argument is not a constant")]
    public void UnreadableRule_IsSkippedWithItsReason(string path, string skipped)
    {
        var skippedRules = snapshot.FindConfig(path).GetProperty("skipped_rules").EnumerateArray().Select(entry => entry.GetString());

        Assert.Contains(skipped, skippedRules);
    }
}
