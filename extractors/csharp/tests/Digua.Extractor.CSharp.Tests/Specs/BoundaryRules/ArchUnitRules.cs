using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.BoundaryRules;

[Collection(ArchitectureRulesSnapshotCollection.Name)]
[Trait("Feature", "相依規則")]
[Trait("Rule", "讀得懂 C# 測試裡用 ArchUnitNET 寫的相依規則：誰不能用誰，或只能用誰")]
public sealed class ArchUnitRules(ArchitectureRulesSnapshot snapshot)
{
    private const string EngineRules = "Shop.ArchTests/EngineRules.cs";

    [Fact(DisplayName = "引擎不能用表單，讀出底下兩種表單，也帶出規則的說明")]
    public void ArchUnitNetRule_ReadsItsNamespacesFromLiteralsAndAProviderField()
    {
        var rule = snapshot.FindRule(EngineRules, "EngineRules.Engine_DoesNotUseForms");

        AssertNamespaces(rule, "forbid", ["Shop.Engine"], ["Shop.Forms.Orders", "Shop.Forms.Returns"]);
        Assert.Equal("the engine does not know any form", rule.GetProperty("comment").GetString());
    }

    [Fact(DisplayName = "範圍用正規表示式寫，一樣讀出引擎不能用回寫")]
    public void ArchUnitNetRule_FollowsGeneratedRegexAndConstPatterns()
    {
        AssertNamespaces(snapshot.FindRule(EngineRules, "EngineRules.Engine_DoesNotUsePostback"), "forbid", ["Shop.Engine"], ["Shop.Postback"]);
    }

    [Theory(DisplayName = "測試有兩組資料，訂單不能用退貨、退貨不能用訂單各算一條")]
    [InlineData("EngineRules.Forms_DoNotUseEachOther(Orders, Returns)", "Shop.Forms.Orders", "Shop.Forms.Returns")]
    [InlineData("EngineRules.Forms_DoNotUseEachOther(Returns, Orders)", "Shop.Forms.Returns", "Shop.Forms.Orders")]
    public void EachDataRow_IsARuleOfItsOwn(string name, string from, string to)
    {
        AssertNamespaces(snapshot.FindRule(EngineRules, name), "forbid", [from], [to]);
    }

    [Fact(DisplayName = "報表只能用引擎，讀成「只能用」")]
    public void OnlyDependOn_IsAnOnlyRule()
    {
        AssertNamespaces(snapshot.FindRule(EngineRules, "EngineRules.Reports_OnlyUseTheEngine"), "only", ["Shop.Reports"], ["Shop.Engine"]);
    }

    private static void AssertNamespaces(JsonElement rule, string mode, string[] from, string[] to)
    {
        var namespaces = rule.GetProperty("namespaces");

        Assert.Equal(mode, namespaces.GetProperty("mode").GetString());
        Assert.Equal(from, namespaces.GetProperty("from").EnumerateArray().Select(entry => entry.GetString()!).ToArray());
        Assert.Equal(to, namespaces.GetProperty("to").EnumerateArray().Select(entry => entry.GetString()!).ToArray());
    }
}
