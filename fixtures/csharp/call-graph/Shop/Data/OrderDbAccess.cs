using System.Data;
using System.Text;
using Dapper;

namespace Shop.Data;

public sealed class OrderDbAccess(IDbConnection orderConnection, RetryPolicy retryPolicy)
{
    private const string SelectOrders = "SELECT id, total FROM shop.orders";
    private const string ArchiveTable = "shop.order_archive";
    private string selectCustomers = "SELECT id, name FROM shop.customers";
    private string selectRefunds = "SELECT id FROM shop.refunds";

    public Task<int> UpdateTotalsAsync(int[] ids) =>
        orderConnection.ExecuteAsync(@"UPDATE shop.orders SET total = 0 WHERE id IN @Ids", new { Ids = ids });

    public Task<IEnumerable<int>> FindCustomerOrdersAsync()
    {
        var sql = "SELECT o.id FROM shop.orders o JOIN shop.customers c ON c.id = o.customer_id";

        return orderConnection.QueryAsync<int>(sql);
    }

    public Task<IEnumerable<int>> FindOrderAsync(int id) => orderConnection.QueryAsync<int>(SelectOrders + " WHERE id = @Id", new { Id = id });

    public Task<int> ArchiveAsync(int id) => orderConnection.ExecuteAsync($"DELETE FROM {ArchiveTable} WHERE id = @Id", new { Id = id });

    public Task<IEnumerable<int>> FindByKindAsync(string kind) => orderConnection.QueryAsync<int>($"SELECT id FROM {ResolveTable(kind)}");

    public Task<IEnumerable<int>> FindInTableAsync(string table) => orderConnection.QueryAsync<int>($"SELECT id FROM {table}");

    public Task<int> RunBuiltQueryAsync()
    {
        var builder = new StringBuilder("SELECT 1");

        return orderConnection.ExecuteAsync(builder.ToString());
    }

    public Task<IEnumerable<int>> FindCustomersAsync() => orderConnection.QueryAsync<int>($"{selectCustomers} WHERE id > 0");

    public Task<IEnumerable<int>> FindRefundsAsync() => orderConnection.QueryAsync<int>(selectRefunds);

    public void UseArchivedRefunds() => selectRefunds = "SELECT id FROM shop.refund_archive";

    public Task RetryAsync() => retryPolicy.ExecuteAsync(() => Task.CompletedTask);

    private static string ResolveTable(string kind) => kind == "archive" ? ArchiveTable : "shop.orders";
}
