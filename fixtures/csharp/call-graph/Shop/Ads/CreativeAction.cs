using System.Data;
using Dapper;

namespace Shop.Ads;

public class CreativeAction
{
    public readonly string Sql;

    public CreativeAction(string sql)
    {
        Sql = sql;
    }

    public Task<int> ExecuteAsync(IDbConnection connection) => connection.ExecuteAsync(Sql);
}
