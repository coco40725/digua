using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.ExternalServices;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出外部服務")]
[Trait("Rule", "C# 打出去的 HTTP 請求，會列出主機、方法和網址")]
public sealed class HttpRequests(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "發通知列成 `notification-service`，附上完整網址和所在檔案")]
    public void HttpCallToAConstantAbsoluteUrl_IsNamedByTheHost()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.NotifyAsync").Single();

        Assert.Equal("notification-service|http|POST http://notification-service/api/notifications|False", Describe(call));
        Assert.Equal("Shop/Integrations/OrderNotifier.cs", call.GetProperty("location").GetProperty("path").GetString());
    }

    [Fact(DisplayName = "用請求物件送出的，讀得到 `HEAD` 和網址")]
    public void SendAsync_ReadsTheVerbAndUrlFromTheRequestMessage()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.PingAsync").Single();

        Assert.Equal("status.example.com|http|HEAD https://status.example.com/ping|False", Describe(call));
    }

    [Fact(DisplayName = "付款只寫相對路徑，主機從註冊時設定的位址補上")]
    public void RelativeUrl_UsesTheBaseAddressRegisteredForTheTypedClient()
    {
        var call = snapshot.ListExternalCalls("PaymentGatewayClient.ChargeAsync").Single();

        Assert.Equal("payments.example.com|http|POST https://payments.example.com/v1/charges|False", Describe(call));
    }

    [Fact(DisplayName = "查庫存的位址設在類別自己裡面，照樣補得上")]
    public void RelativeUrl_UsesTheBaseAddressSetInsideTheClientType()
    {
        var call = snapshot.ListExternalCalls("StockApi.FindStockAsync").Single();

        Assert.Equal("inventory-service|http|GET http://inventory-service/api/stock/{sku}|False", Describe(call));
    }

    [Fact(DisplayName = "用名稱取得的搜尋連線，補上那個名稱註冊的位址")]
    public void NamedClient_UsesTheBaseAddressRegisteredUnderItsName()
    {
        var call = snapshot.ListExternalCalls("SearchGateway.SearchAsync").Single();

        Assert.Equal("search-service|http|GET http://search-service/q?term={term}|False", Describe(call));
    }

    private static string Describe(JsonElement call)
    {
        return $"{call.GetProperty("service").GetString()}|{call.GetProperty("kind").GetString()}|{call.GetProperty("target").GetString()}|{call.GetProperty("heuristic").GetBoolean()}";
    }
}
