using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.TestCoverage;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "測試覆蓋")]
[Trait("Rule", "C# 測試用字串送 GraphQL 查詢，看得出測到哪些欄位")]
public sealed class GraphqlTestRequests(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "只寫欄位、沒寫大括號，讀成查詢 `order` 的 `id` 和 `total`")]
    public void SelectionWithoutBraces_IsAQueryFromTheTestMethod()
    {
        var request = FindRequest("CatalogGraphqlTests.LoadOrder");

        Assert.Equal("query", request.GetProperty("operation").GetString());
        Assert.Equal(["order"], ReadList(request, "root_fields"));
        Assert.Equal(["order.id", "order.total"], ReadList(request, "nested_fields"));
    }

    [Fact(DisplayName = "查詢放在常數裡，算在用到它的測試上，共用片段也展開")]
    public void QueryInAFieldConstant_IsSentByTheMethodReadingIt_WithFragmentsExpanded()
    {
        var request = FindRequest("CatalogGraphqlTests.LoadFeatured");

        Assert.Equal(["featured"], ReadList(request, "root_fields"));
        Assert.Equal(["featured.discount", "featured.id"], ReadList(request, "nested_fields").Order(StringComparer.Ordinal));
    }

    [Fact(DisplayName = "訂單編號是變數，照樣讀成修改 `renameOrder`")]
    public void InterpolatedArgumentValue_StillReadsAsAMutation()
    {
        var request = FindRequest("CatalogGraphqlTests.RenameOrder");

        Assert.Equal("mutation", request.GetProperty("operation").GetString());
        Assert.Equal(["renameOrder"], ReadList(request, "root_fields"));
    }

    [Fact(DisplayName = "一般文字、JSON 和只負責包大括號的函式，都不算查詢")]
    public void PlainWordsJsonAndTheWrappingHelper_AreNotRequests()
    {
        string[] senders = ["CatalogGraphqlTests.SayHello", "CatalogGraphqlTests.SendJson", "CatalogGraphqlTests.Send("];

        Assert.All(senders, sender => Assert.Empty(ListRequests(sender)));
    }

    private JsonElement FindRequest(string senderFragment) => Assert.Single(ListRequests(senderFragment));

    private List<JsonElement> ListRequests(string senderFragment)
    {
        return snapshot.Root.GetProperty("outbound_requests").EnumerateArray()
            .Where(request => request.GetProperty("from").GetString()!.Contains(senderFragment, StringComparison.Ordinal))
            .ToList();
    }

    private static List<string> ReadList(JsonElement request, string propertyName) => request.GetProperty(propertyName).EnumerateArray().Select(item => item.GetString()!).ToList();
}
