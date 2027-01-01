using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.ExternalServices;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出外部服務")]
[Trait("Rule", "C# 的 HTTP 請求看不出主機時，用連線或類別的名稱代替，標成推測")]
public sealed class GuessedHosts(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "`legacy` 連線沒設位址，服務名寫 `legacy`")]
    public void NamedClientWithoutABaseAddress_IsAGuessNamedByTheClientName()
    {
        var call = snapshot.ListExternalCalls("SearchGateway.SearchLegacyAsync").Single();

        Assert.Equal("legacy|http|GET|True", Describe(call));
    }

    [Fact(DisplayName = "退款網址執行時才知道，服務名寫發出請求的類別")]
    public void UrlKnownOnlyAtRuntime_IsAGuessNamedByTheCallingType()
    {
        var call = snapshot.ListExternalCalls("RefundClient.RefundAsync").Single();

        Assert.Equal("RefundClient|http|DELETE|True", Describe(call));
    }

    private static string Describe(JsonElement call)
    {
        return $"{call.GetProperty("service").GetString()}|{call.GetProperty("kind").GetString()}|{call.GetProperty("target").GetString()}|{call.GetProperty("heuristic").GetBoolean()}";
    }
}
