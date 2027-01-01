using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.ExternalServices;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出外部服務")]
[Trait("Rule", "呼叫 gRPC、Redis、雲端儲存和 Kafka，會列出是哪個服務和對象")]
public sealed class SdkCalls(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "保留庫存列成 gRPC 呼叫")]
    public void GrpcClientCall_IsNamedByTheClientType()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.ReserveAsync").Single();

        Assert.Equal("InventoryClient|grpc|ReserveAsync|False", Describe(call));
    }

    [Fact(DisplayName = "刪快取列成 Redis，附上 `order:{id}`")]
    public void RedisCall_IsACacheCallOnTheKey()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.ForgetAsync").Single();

        Assert.Equal("Redis|cache|KeyDeleteAsync order:{id}|False", Describe(call));
    }

    [Fact(DisplayName = "讀寫快取時，附上 key 的樣式和存的是訂單")]
    public void RedisSetAndGetThroughLocalKey_KeepKeyPatternAndValueType()
    {
        var writeCall = snapshot.ListExternalCalls("OrderNotifier.RememberOrderAsync").Single();
        var readCall = snapshot.ListExternalCalls("OrderNotifier.RecallOrderAsync").Single();

        Assert.Equal("Redis|cache|StringSetAsync order:{id} (Order)|False", Describe(writeCall));
        Assert.Equal("Redis|cache|StringGetAsync order:{id} -> Order|False", Describe(readCall));
    }

    [Fact(DisplayName = "用 `IDistributedCache` 刪快取，列成 `DistributedCache`，附上 `page:{id}`")]
    public void DistributedCacheCall_IsACacheCallOnTheKey()
    {
        var call = snapshot.ListExternalCalls("PageCache.ForgetPageAsync").Single();

        Assert.Equal("DistributedCache|cache|RemoveAsync page:{id}|False", Describe(call));
    }

    [Fact(DisplayName = "上傳到 GCS，列出 bucket `shop-audit-archive`")]
    public void GcsUploadToAConstantBucket_NamesTheBucket()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.ArchiveAsync").Single();

        Assert.Equal("GCS shop-audit-archive|storage|UploadObjectAsync orders/{id}.json|False", Describe(call));
    }

    [Fact(DisplayName = "bucket 執行時才知道，只寫 GCS，標成推測")]
    public void GcsUploadToAVariableBucket_IsAGuess()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.ArchiveToAsync").Single();

        Assert.Equal("GCS|storage|UploadObjectAsync orders/latest.json|True", Describe(call));
    }

    [Fact(DisplayName = "上傳到 Azure Blob，附上檔案路徑")]
    public void AzureBlobUpload_IsAStorageCall()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.KeepAsync").Single();

        Assert.Equal("Azure Blob|storage|UploadBlobAsync orders/latest.json|False", Describe(call));
    }

    [Fact(DisplayName = "送訊息到 Kafka，列出 topic `order-events`")]
    public void KafkaProduce_IsAQueueCallNamedByTheTopic()
    {
        var call = snapshot.ListExternalCalls("OrderNotifier.PublishAsync").Single();

        Assert.Equal("Kafka order-events|queue|ProduceAsync order-events|False", Describe(call));
    }

    private static string Describe(JsonElement call)
    {
        return $"{call.GetProperty("service").GetString()}|{call.GetProperty("kind").GetString()}|{call.GetProperty("target").GetString()}|{call.GetProperty("heuristic").GetBoolean()}";
    }
}
