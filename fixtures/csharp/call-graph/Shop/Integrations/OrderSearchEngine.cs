namespace Shop.Integrations;

public sealed class OrderSearchEngine
{
    public Task<string> SearchAsync(string term) => Task.FromResult(term);
}
