using Microsoft.Extensions.Caching.Distributed;

namespace Shop.Integrations;

public sealed class PageCache(IDistributedCache cache)
{
    public Task ForgetPageAsync(int id) => cache.RemoveAsync($"page:{id}");
}
