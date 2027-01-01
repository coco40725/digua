using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.ExternalServices;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出外部服務")]
[Trait("Rule", "查搜尋引擎會列出是哪個索引，看不出來就標成推測")]
public sealed class SearchIndexes(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "索引寫在查詢設定裡，列出 `shop-orders`")]
    public void ElasticsearchSearchThroughAClientProperty_NamesTheIndexFromTheDescriptor()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindAsync").Single();

        Assert.Equal("Elasticsearch shop-orders|search|SearchAsync shop-orders|False", Describe(call));
    }

    [Fact(DisplayName = "寫入一筆訂單，列出 `shop-orders`")]
    public void ElasticsearchIndexAsync_ReadsTheIndexFromTheDescriptorLambda()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.SaveAsync").Single();

        Assert.Equal("Elasticsearch shop-orders|search|IndexAsync shop-orders|False", Describe(call));
    }

    [Fact(DisplayName = "索引寫在請求物件裡，照樣讀得到")]
    public void ElasticsearchSearchRequest_ReadsTheIndexFromTheConstructor()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindByRequestAsync").Single();

        Assert.Equal("Elasticsearch shop-orders|search|SearchAsync shop-orders|False", Describe(call));
    }

    [Fact(DisplayName = "重新整理索引也算，列出 `shop-orders`")]
    public void ElasticsearchNamespacedClient_IsASearchCall()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.RefreshAsync").Single();

        Assert.Equal("Elasticsearch shop-orders|search|RefreshAsync shop-orders|False", Describe(call));
    }

    [Fact(DisplayName = "查詢沒寫索引，用設定的預設索引 `legacy-orders`")]
    public void NestSearchWithoutAnIndex_UsesTheDefaultIndex()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindLegacyAsync").Single();

        Assert.Equal("Elasticsearch legacy-orders|search|SearchAsync legacy-orders|False", Describe(call));
    }

    [Fact(DisplayName = "索引執行時才知道，只寫 Elasticsearch，標成推測")]
    public void ElasticsearchIndexKnownOnlyAtRuntime_IsAGuess()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindInAsync").Single();

        Assert.Equal("Elasticsearch|search|SearchAsync|True", Describe(call));
    }

    [Fact(DisplayName = "直接送原始請求、路徑不明，標成推測")]
    public void ElasticsearchRawTransportRequest_IsAGuessedSearchCall()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.SendRawAsync").Single();

        Assert.Equal("Elasticsearch|search|RequestAsync|True", Describe(call));
    }

    [Fact(DisplayName = "OpenSearch 沒寫索引也沒有預設，標成推測")]
    public void OpenSearchWithoutAnyIndex_IsAGuess()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindOpenAsync").Single();

        Assert.Equal("OpenSearch|search|SearchAsync|True", Describe(call));
    }

    private static string Describe(JsonElement call)
    {
        return $"{call.GetProperty("service").GetString()}|{call.GetProperty("kind").GetString()}|{call.GetProperty("target").GetString()}|{call.GetProperty("heuristic").GetBoolean()}";
    }
}
