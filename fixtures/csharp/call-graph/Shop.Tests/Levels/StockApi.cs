namespace Shop.Tests.Levels;

public sealed class StockApi(HttpMessageHandler? handler)
{
    public Task Load()
    {
        var client = handler is null ? new HttpClient() : new HttpClient(handler);

        return client.GetAsync("http://stock.local");
    }
}
