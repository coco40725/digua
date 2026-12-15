using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ArchitectureRulesSnapshotCollection.Name)]
public sealed class ArchitectureRuleTests(ArchitectureRulesSnapshot snapshot)
{
    private const string EngineRules = "Shop.ArchTests/EngineRules.cs";
    private const string PostbackRules = "Shop.ArchTests/PostbackRules.cs";

    [Fact]
    public void EachTestFile_IsOneConfigOfItsTool()
    {
        Assert.Equal("ArchUnitNET", snapshot.FindConfig(EngineRules).GetProperty("tool").GetString());
        Assert.Equal("NetArchTest", snapshot.FindConfig(PostbackRules).GetProperty("tool").GetString());
    }

    [Fact]
    public void ArchUnitNetRule_ReadsItsNamespacesFromLiteralsAndAProviderField()
    {
        var rule = snapshot.FindRule(EngineRules, "EngineRules.Engine_DoesNotUseForms");

        AssertNamespaces(rule, "forbid", ["Shop.Engine"], ["Shop.Forms.Orders", "Shop.Forms.Returns"]);
        Assert.Equal("the engine does not know any form", rule.GetProperty("comment").GetString());
    }

    [Fact]
    public void ArchUnitNetRule_FollowsGeneratedRegexAndConstPatterns()
    {
        AssertNamespaces(snapshot.FindRule(EngineRules, "EngineRules.Engine_DoesNotUsePostback"), "forbid", ["Shop.Engine"], ["Shop.Postback"]);
    }

    [Theory]
    [InlineData("EngineRules.Forms_DoNotUseEachOther(Orders, Returns)", "Shop.Forms.Orders", "Shop.Forms.Returns")]
    [InlineData("EngineRules.Forms_DoNotUseEachOther(Returns, Orders)", "Shop.Forms.Returns", "Shop.Forms.Orders")]
    public void EachDataRow_IsARuleOfItsOwn(string name, string from, string to)
    {
        AssertNamespaces(snapshot.FindRule(EngineRules, name), "forbid", [from], [to]);
    }

    [Fact]
    public void OnlyDependOn_IsAnOnlyRule()
    {
        AssertNamespaces(snapshot.FindRule(EngineRules, "EngineRules.Reports_OnlyUseTheEngine"), "only", ["Shop.Reports"], ["Shop.Engine"]);
    }

    [Fact]
    public void NetArchTestRule_MatchesDependenciesBelowTheNamedNamespace()
    {
        AssertNamespaces(snapshot.FindRule(PostbackRules, "PostbackRules.Postback_DoesNotUseForms"), "forbid", ["Shop.Postback"], ["Shop.Forms.Orders", "Shop.Forms.Returns"]);
        AssertNamespaces(snapshot.FindRule(PostbackRules, "PostbackRules.Reports_DoNotUsePostbackOrForms"), "forbid", ["Shop.Reports"], ["Shop.Forms.Orders", "Shop.Forms.Returns", "Shop.Postback"]);
    }

    [Theory]
    [InlineData(EngineRules, "EngineRules.NamespaceFromAnArray_IsSkipped: an argument is not a constant")]
    [InlineData(EngineRules, "EngineRules.NameFilter_IsSkipped: filters types by HaveNameEndingWith")]
    [InlineData(PostbackRules, "PostbackRules.Forbid: an argument is not a constant")]
    public void UnreadableRule_IsSkippedWithItsReason(string path, string skipped)
    {
        var skippedRules = snapshot.FindConfig(path).GetProperty("skipped_rules").EnumerateArray().Select(entry => entry.GetString());

        Assert.Contains(skipped, skippedRules);
    }

    private static void AssertNamespaces(JsonElement rule, string mode, string[] from, string[] to)
    {
        var namespaces = rule.GetProperty("namespaces");

        Assert.Equal(mode, namespaces.GetProperty("mode").GetString());
        Assert.Equal(from, namespaces.GetProperty("from").EnumerateArray().Select(entry => entry.GetString()!).ToArray());
        Assert.Equal(to, namespaces.GetProperty("to").EnumerateArray().Select(entry => entry.GetString()!).ToArray());
    }
}
