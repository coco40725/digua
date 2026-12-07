namespace Shop.HotChocolate;

public abstract class BatchDataLoader<TKey, TValue>
    where TKey : notnull
{
    public async Task<TValue> LoadAsync(TKey key) => (await LoadBatchAsync([key]))[key];

    protected abstract Task<IReadOnlyDictionary<TKey, TValue>> LoadBatchAsync(IReadOnlyList<TKey> keys);
}
