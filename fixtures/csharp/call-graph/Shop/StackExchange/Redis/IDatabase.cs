namespace StackExchange.Redis;

public interface IDatabase
{
    Task<bool> KeyDeleteAsync(RedisKey key);

    Task<string?> StringGetAsync(RedisKey key);

    Task<bool> StringSetAsync(RedisKey key, string value);
}
