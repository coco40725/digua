using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class ExternalCallTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void HttpCallToAConstantAbsoluteUrl_IsNamedByTheHost()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.NotifyAsync").Single();

        Assert.Equal("notification-service|http|POST http://notification-service/api/notifications|False", Describe(call));
        Assert.Equal("Shop/Integrations/OrderNotifier.cs", call.GetProperty("location").GetProperty("path").GetString());
    }

    [Fact]
    public void SendAsync_ReadsTheVerbAndUrlFromTheRequestMessage()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.PingAsync").Single();

        Assert.Equal("status.example.com|http|HEAD https://status.example.com/ping|False", Describe(call));
    }

    [Fact]
    public void RelativeUrl_UsesTheBaseAddressRegisteredForTheTypedClient()
    {
        var call = snapshot.ListExternalCalls("PaymentGatewayClient.ChargeAsync").Single();

        Assert.Equal("payments.example.com|http|POST https://payments.example.com/v1/charges|False", Describe(call));
    }

    [Fact]
    public void RelativeUrl_UsesTheBaseAddressSetInsideTheClientType()
    {
        var call = snapshot.ListExternalCalls("StockApi.FindStockAsync").Single();

        Assert.Equal("inventory-service|http|GET http://inventory-service/api/stock/{sku}|False", Describe(call));
    }

    [Fact]
    public void NamedClient_UsesTheBaseAddressRegisteredUnderItsName()
    {
        var call = snapshot.ListExternalCalls("SearchGateway.SearchAsync").Single();

        Assert.Equal("search-service|http|GET http://search-service/q?term={term}|False", Describe(call));
    }

    [Fact]
    public void NamedClientWithoutABaseAddress_IsAGuessNamedByTheClientName()
    {
        var call = snapshot.ListExternalCalls("SearchGateway.SearchLegacyAsync").Single();

        Assert.Equal("legacy|http|GET|True", Describe(call));
    }

    [Fact]
    public void UrlKnownOnlyAtRuntime_IsAGuessNamedByTheCallingType()
    {
        var call = snapshot.ListExternalCalls("RefundClient.RefundAsync").Single();

        Assert.Equal("RefundClient|http|DELETE|True", Describe(call));
    }

    [Fact]
    public void GetAsyncOnAnOrdinaryClass_IsNotAnExternalCall()
    {
        Assert.Empty(snapshot.ListExternalCalls("OrderNotifier.LookUpAsync"));
    }

    [Fact]
    public void GrpcClientCall_IsNamedByTheClientType()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.ReserveAsync").Single();

        Assert.Equal("InventoryClient|grpc|ReserveAsync|False", Describe(call));
    }

    [Fact]
    public void RedisCall_IsACacheCallOnTheKey()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.ForgetAsync").Single();

        Assert.Equal("Redis|cache|KeyDeleteAsync order:{id}|False", Describe(call));
    }

    [Fact]
    public void RedisSetAndGetThroughLocalKey_KeepKeyPatternAndValueType()
    {
        var writeCall = snapshot.ListExternalCalls("OrderNotifier.RememberOrderAsync").Single();
        var readCall = snapshot.ListExternalCalls("OrderNotifier.RecallOrderAsync").Single();

        Assert.Equal("Redis|cache|StringSetAsync order:{id} (Order)|False", Describe(writeCall));
        Assert.Equal("Redis|cache|StringGetAsync order:{id} -> Order|False", Describe(readCall));
    }

    [Fact]
    public void GcsUploadToAConstantBucket_NamesTheBucket()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.ArchiveAsync").Single();

        Assert.Equal("GCS shop-audit-archive|storage|UploadObjectAsync orders/{id}.json|False", Describe(call));
    }

    [Fact]
    public void GcsUploadToAVariableBucket_IsAGuess()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.ArchiveToAsync").Single();

        Assert.Equal("GCS|storage|UploadObjectAsync orders/latest.json|True", Describe(call));
    }

    [Fact]
    public void KafkaProduce_IsAQueueCallNamedByTheTopic()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.PublishAsync").Single();

        Assert.Equal("Kafka order-events|queue|ProduceAsync order-events|False", Describe(call));
    }

    [Fact]
    public void AzureBlobUpload_IsAStorageCall()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.KeepAsync").Single();

        Assert.Equal("Azure Blob|storage|UploadBlobAsync orders/latest.json|False", Describe(call));
    }

    [Fact]
    public void ElasticsearchSearchThroughAClientProperty_NamesTheIndexFromTheDescriptor()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindAsync").Single();

        Assert.Equal("Elasticsearch shop-orders|search|SearchAsync shop-orders|False", Describe(call));
    }

    [Fact]
    public void ElasticsearchIndexAsync_ReadsTheIndexFromTheDescriptorLambda()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.SaveAsync").Single();

        Assert.Equal("Elasticsearch shop-orders|search|IndexAsync shop-orders|False", Describe(call));
    }

    [Fact]
    public void ElasticsearchSearchRequest_ReadsTheIndexFromTheConstructor()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindByRequestAsync").Single();

        Assert.Equal("Elasticsearch shop-orders|search|SearchAsync shop-orders|False", Describe(call));
    }

    [Fact]
    public void ElasticsearchIndexKnownOnlyAtRuntime_IsAGuess()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindInAsync").Single();

        Assert.Equal("Elasticsearch|search|SearchAsync|True", Describe(call));
    }

    [Fact]
    public void ElasticsearchNamespacedClient_IsASearchCall()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.RefreshAsync").Single();

        Assert.Equal("Elasticsearch shop-orders|search|RefreshAsync shop-orders|False", Describe(call));
    }

    [Fact]
    public void ElasticsearchRawTransportRequest_IsAGuessedSearchCall()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.SendRawAsync").Single();

        Assert.Equal("Elasticsearch|search|RequestAsync|True", Describe(call));
    }

    [Fact]
    public void NestSearchWithoutAnIndex_UsesTheDefaultIndex()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindLegacyAsync").Single();

        Assert.Equal("Elasticsearch legacy-orders|search|SearchAsync legacy-orders|False", Describe(call));
    }

    [Fact]
    public void OpenSearchWithoutAnyIndex_IsAGuess()
    {
        var call = snapshot.ListExternalCalls("OrderSearch.FindOpenAsync").Single();

        Assert.Equal("OpenSearch|search|SearchAsync|True", Describe(call));
    }

    [Fact]
    public void SearchIndexFromAParameter_FollowsTheCallerToItsConstant()
    {
        var call = snapshot.ListExternalCalls("ReportIndexStore.RefreshAsync").Single();

        Assert.Equal("Elasticsearch orders-live|search|RefreshAsync orders-live|False", Describe(call));
    }

    [Fact]
    public void RawTransportPath_ListsEveryAliasTheOptionsAndIndexImplementationsCanBuild()
    {
        var calls = snapshot.ListExternalCalls("ReportIndexStore.SendJsonAsync").Select(Describe).Order(StringComparer.Ordinal);

        Assert.Equal(["Elasticsearch shop-reports-items|search|RequestAsync shop-reports-items|True", "Elasticsearch shop-reports|search|RequestAsync shop-reports|True"], calls);
    }

    [Fact]
    public void VersionedIndexPrefix_KeepsTheWildcardAndSkipsAnUnsetPrefix()
    {
        var calls = snapshot.ListExternalCalls("ReportIndexStore.RefreshVersionsAsync").Select(Describe).Order(StringComparer.Ordinal);

        Assert.Equal(["Elasticsearch shop-reports-items-v*|search|RefreshAsync shop-reports-items-v*|True", "Elasticsearch shop-reports-v*|search|RefreshAsync shop-reports-v*|True"], calls);
    }

    [Fact]
    public void SearchAsyncOnAnOrdinaryClass_IsNotAnExternalCall()
    {
        Assert.Empty(snapshot.ListExternalCalls("OrderSearch.FindLocalAsync"));
    }

    private static string Describe(JsonElement call)
    {
        return $"{call.GetProperty("service").GetString()}|{call.GetProperty("kind").GetString()}|{call.GetProperty("target").GetString()}|{call.GetProperty("heuristic").GetBoolean()}";
    }
}
