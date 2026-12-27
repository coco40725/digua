using System.Data;
using Dapper;

namespace Shop.Ads;

public sealed class CodeList(string sql)
{
    public Task<IEnumerable<string>> LoadAsync(IDbConnection connection) => connection.QueryAsync<string>(sql);
}
