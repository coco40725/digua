using System.Data;

namespace Dapper;

public static class SqlMapper
{
    public static Task<int> ExecuteAsync(this IDbConnection connection, string sql, object? param = null) => Task.FromResult(0);

    public static Task<IEnumerable<T>> QueryAsync<T>(this IDbConnection connection, string sql, object? param = null) => Task.FromResult(Enumerable.Empty<T>());
}
