namespace Digua.Extractor.CSharp.Tests.Specs.TestCoverage;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "測試覆蓋")]
[Trait("Rule", "C# 只有測試專案裡的 GraphQL 字串才算測試送出的查詢")]
public sealed class ProductionGraphql(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "正式程式的 `CatalogQueryText` 也寫了查詢字串：不列，列出來的每一筆都來自測試專案")]
    public void ProductionCode_DoesNotSendGraphqlRequests()
    {
        Assert.All(snapshot.Root.GetProperty("outbound_requests").EnumerateArray(), request => Assert.StartsWith("cs:Shop.Tests:", request.GetProperty("from").GetString(), StringComparison.Ordinal));
    }
}
