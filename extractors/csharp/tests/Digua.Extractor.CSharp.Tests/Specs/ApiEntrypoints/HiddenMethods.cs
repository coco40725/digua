namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "不對外開放的方法不會列成 API")]
public sealed class HiddenMethods(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "Controller 裡的 private 輔助方法不算")]
    public void PrivateControllerHelper_IsNotAnEntrypoint()
    {
        Assert.False(snapshot.FindSymbol("OrderController.Normalize")!.Value.TryGetProperty("entrypoint", out _));
    }

    [Fact(DisplayName = "GraphQL 型別的建構子不算")]
    public void GraphTypeConstructor_IsNotAnEntrypoint()
    {
        Assert.False(snapshot.FindSymbol("OrderType..ctor")!.Value.TryGetProperty("entrypoint", out _));
    }

    [Fact(DisplayName = "負責登記端點的方法自己不算")]
    public void MappingMethod_IsNotItselfAnEntrypoint()
    {
        Assert.False(snapshot.FindSymbol("OrderEndpoints.Map")!.Value.TryGetProperty("entrypoint", out _));
    }

    [Fact(DisplayName = "標了 `[GraphQLIgnore]` 的方法和 private 方法不算")]
    public void IgnoredAndPrivateMethods_AreNotFields()
    {
        Assert.False(snapshot.FindSymbol("CatalogQuery.CountIgnored")!.Value.TryGetProperty("entrypoint", out _));
        Assert.False(snapshot.FindSymbol("CatalogQuery.Normalize")!.Value.TryGetProperty("entrypoint", out _));
    }

    [Fact(DisplayName = "一般類別的公開方法不算")]
    public void PublicMethodOfAnOrdinaryClass_IsNotAField()
    {
        Assert.False(snapshot.FindSymbol("OrderService.FindAsync")!.Value.TryGetProperty("entrypoint", out _));
    }
}
