namespace Microsoft.Extensions.Caching.Distributed;

public interface IDistributedCache
{
    Task<byte[]?> GetAsync(string key);

    Task RemoveAsync(string key);
}
