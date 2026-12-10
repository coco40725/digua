using System.Data;

namespace Dapper.Contrib.Extensions;

public static class SqlMapperExtensions
{
    public static Task<T?> GetAsync<T>(this IDbConnection connection, object id) where T : class => Task.FromResult<T?>(null);

    public static Task<IEnumerable<T>> GetAllAsync<T>(this IDbConnection connection) where T : class => Task.FromResult(Enumerable.Empty<T>());

    public static Task<int> InsertAsync<T>(this IDbConnection connection, T entityToInsert) where T : class => Task.FromResult(0);

    public static Task<bool> UpdateAsync<T>(this IDbConnection connection, T entityToUpdate) where T : class => Task.FromResult(true);

    public static Task<bool> DeleteAsync<T>(this IDbConnection connection, T entityToDelete) where T : class => Task.FromResult(true);
}
