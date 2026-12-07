namespace StackExchange.Redis;

public interface IDatabase
{
    Task<bool> KeyDeleteAsync(RedisKey key);
}
