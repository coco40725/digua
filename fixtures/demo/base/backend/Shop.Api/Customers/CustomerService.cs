using System.Data;
using Dapper;

namespace Shop.Api.Customers;

/// <summary>客戶資料的查詢。</summary>
public sealed class CustomerService(IDbConnection connection)
{
    /// <summary>依編號找客戶。</summary>
    /// <param name="id">客戶編號</param>
    /// <returns>符合的客戶編號</returns>
    public Task<IEnumerable<int>> FindAsync(int id) => connection.QueryAsync<int>("SELECT id FROM shop.customers WHERE id = @Id", new { Id = id });
}
