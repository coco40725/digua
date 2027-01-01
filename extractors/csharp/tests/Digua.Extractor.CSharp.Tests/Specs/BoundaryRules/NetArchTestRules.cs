using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.BoundaryRules;

[Collection(ArchitectureRulesSnapshotCollection.Name)]
[Trait("Feature", "相依規則")]
[Trait("Rule", "讀得懂用 NetArchTest 寫的相依規則，指定的範圍包含底下的全部")]
public sealed class NetArchTestRules(ArchitectureRulesSnapshot snapshot)
{
    private const string EngineRules = "Shop.ArchTests/EngineRules.cs";
    private const string PostbackRules = "Shop.ArchTests/PostbackRules.cs";

    [Fact(DisplayName = "回寫不能用表單，訂單和退貨表單都算在內")]
    public void NetArchTestRule_MatchesDependenciesBelowTheNamedNamespace()
    {
        AssertNamespaces(snapshot.FindRule(PostbackRules, "PostbackRules.Postback_DoesNotUseForms"), "forbid", ["Shop.Postback"], ["Shop.Forms.Orders", "Shop.Forms.Returns"]);
        AssertNamespaces(snapshot.FindRule(PostbackRules, "PostbackRules.Reports_DoNotUsePostbackOrForms"), "forbid", ["Shop.Reports"], ["Shop.Forms.Orders", "Shop.Forms.Returns", "Shop.Postback"]);
    }

    [Fact(DisplayName = "兩個測試檔各自標出用的是哪一套工具")]
    public void EachTestFile_IsOneConfigOfItsTool()
    {
        Assert.Equal("ArchUnitNET", snapshot.FindConfig(EngineRules).GetProperty("tool").GetString());
        Assert.Equal("NetArchTest", snapshot.FindConfig(PostbackRules).GetProperty("tool").GetString());
    }

    private static void AssertNamespaces(JsonElement rule, string mode, string[] from, string[] to)
    {
        var namespaces = rule.GetProperty("namespaces");

        Assert.Equal(mode, namespaces.GetProperty("mode").GetString());
        Assert.Equal(from, namespaces.GetProperty("from").EnumerateArray().Select(entry => entry.GetString()!).ToArray());
        Assert.Equal(to, namespaces.GetProperty("to").EnumerateArray().Select(entry => entry.GetString()!).ToArray());
    }
}
