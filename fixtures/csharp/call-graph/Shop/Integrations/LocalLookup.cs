namespace Shop.Integrations;

public sealed class LocalLookup
{
    public Task<string> GetAsync(string key) => Task.FromResult(key);

    public Task<string> PostAsync(string key) => Task.FromResult(key);
}
