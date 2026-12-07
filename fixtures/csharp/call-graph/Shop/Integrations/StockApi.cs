namespace Shop.Integrations;

public sealed class StockApi
{
    private readonly HttpClient http;

    public StockApi(HttpClient http)
    {
        http.BaseAddress = new Uri("http://inventory-service/");
        this.http = http;
    }

    public Task<string> FindStockAsync(int sku) => http.GetStringAsync("api/stock/" + sku);
}
