namespace Shop.EntityFrameworkCore;

public static class QueryableExtensions
{
    public static Task<int> ExecuteDeleteAsync<TEntity>(this IEnumerable<TEntity> source) => Task.FromResult(0);
}
