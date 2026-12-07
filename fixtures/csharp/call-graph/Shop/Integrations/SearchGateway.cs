namespace Shop.Integrations;

public sealed class SearchGateway(IHttpClientFactory factory)
{
    public Task<string> SearchAsync(string term) => factory.CreateClient("search").GetStringAsync($"q?term={term}");

    public Task<string> SearchLegacyAsync(string path) => factory.CreateClient("legacy").GetStringAsync(path);
}
