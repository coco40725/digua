using System.Net.Http.Json;
using System.Text.Json;
using Azure.Storage.Blobs;
using Confluent.Kafka;
using Google.Cloud.Storage.V1;
using StackExchange.Redis;

namespace Shop.Integrations;

public sealed class OrderNotifier(
    HttpClient http,
    IDatabase cache,
    StorageClient storage,
    IProducer<string, string> producer,
    BlobContainerClient container,
    InventoryClient inventory,
    LocalLookup lookup)
{
    public Task NotifyAsync(int id) => http.PostAsJsonAsync("http://notification-service/api/notifications", new { id });

    public Task<HttpResponseMessage> PingAsync() => http.SendAsync(new HttpRequestMessage(HttpMethod.Head, "https://status.example.com/ping"));

    public Task ForgetAsync(int id) => cache.KeyDeleteAsync($"order:{id}");

    public async Task RememberOrderAsync(int id, Shop.Orders.Order order)
    {
        var key = $"order:{id}";

        await cache.StringSetAsync(key, JsonSerializer.Serialize(order));
    }

    public async Task<Shop.Orders.Order?> RecallOrderAsync(int id)
    {
        var key = $"order:{id}";

        return JsonSerializer.Deserialize<Shop.Orders.Order>(await cache.StringGetAsync(key) ?? "{}");
    }

    public Task ArchiveAsync(int id, Stream content) => storage.UploadObjectAsync("shop-audit-archive", $"orders/{id}.json", "application/json", content);

    public Task ArchiveToAsync(string bucket, Stream content) => storage.UploadObjectAsync(bucket, "orders/latest.json", null, content);

    public Task PublishAsync(string payload) => producer.ProduceAsync("order-events", payload);

    public Task KeepAsync(Stream content) => container.UploadBlobAsync("orders/latest.json", content);

    public Task<int> ReserveAsync(int sku) => inventory.ReserveAsync(sku);

    public async Task<string> LookUpAsync(string key) => await lookup.GetAsync(key) + await lookup.PostAsync(key);
}
