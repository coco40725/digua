using System.Data;
using Dapper;

namespace Shop.Ads;

public sealed class MutableAction
{
    public string Sql;

    public MutableAction(string sql)
    {
        Sql = sql;
    }

    public void Replace(string sql) => Sql = sql;

    public Task<int> ExecuteAsync(IDbConnection connection) => connection.ExecuteAsync(Sql);
}
