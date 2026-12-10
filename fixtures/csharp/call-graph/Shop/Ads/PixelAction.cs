using System.Data;
using Dapper;

namespace Shop.Ads;

public sealed class PixelAction
{
    public PixelAction(string sql)
    {
        Sql = sql;
    }

    public string Sql { get; }

    public Task<int> ExecuteAsync(IDbConnection connection) => connection.ExecuteAsync(Sql);
}
