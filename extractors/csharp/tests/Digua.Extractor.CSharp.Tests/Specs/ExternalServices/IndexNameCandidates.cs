using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.ExternalServices;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出外部服務")]
[Trait("Rule", "索引名稱由參數、設定檔或好幾種實作組成時，會推出每一種可能")]
public sealed class IndexNameCandidates(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "索引由呼叫的人傳進來，找到 `orders-live`")]
    public void SearchIndexFromAParameter_FollowsTheCallerToItsConstant()
    {
        var call = snapshot.ListExternalCalls("ReportIndexStore.RefreshAsync").Single();

        Assert.Equal("Elasticsearch orders-live|search|RefreshAsync orders-live|False", Describe(call));
    }

    [Fact(DisplayName = "設定檔的名稱配上兩種索引，列出 `shop-reports` 和 `shop-reports-items`，都標成推測")]
    public void RawTransportPath_ListsEveryAliasTheOptionsAndIndexImplementationsCanBuild()
    {
        var calls = snapshot.ListExternalCalls("ReportIndexStore.SendJsonAsync").Select(Describe).Order(StringComparer.Ordinal);

        Assert.Equal(["Elasticsearch shop-reports-items|search|RequestAsync shop-reports-items|True", "Elasticsearch shop-reports|search|RequestAsync shop-reports|True"], calls);
    }

    [Fact(DisplayName = "索引帶版本號時列成 `shop-reports-v*`，沒設定的前綴不列")]
    public void VersionedIndexPrefix_KeepsTheWildcardAndSkipsAnUnsetPrefix()
    {
        var calls = snapshot.ListExternalCalls("ReportIndexStore.RefreshVersionsAsync").Select(Describe).Order(StringComparer.Ordinal);

        Assert.Equal(["Elasticsearch shop-reports-items-v*|search|RefreshAsync shop-reports-items-v*|True", "Elasticsearch shop-reports-v*|search|RefreshAsync shop-reports-v*|True"], calls);
    }

    private static string Describe(JsonElement call)
    {
        return $"{call.GetProperty("service").GetString()}|{call.GetProperty("kind").GetString()}|{call.GetProperty("target").GetString()}|{call.GetProperty("heuristic").GetBoolean()}";
    }
}
