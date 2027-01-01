namespace Shop.EntityFrameworkCore;

public static class QueryableExtensions
{
    public static Task<int> ExecuteDeleteAsync<TEntity>(this IEnumerable<TEntity> source) => Task.FromResult(0);

    public static Task<int> ExecuteUpdateAsync<TEntity>(this IEnumerable<TEntity> source, Func<TEntity, object> setters) => Task.FromResult(0);
}
