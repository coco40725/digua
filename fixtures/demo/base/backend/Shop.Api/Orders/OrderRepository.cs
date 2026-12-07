using System.Data;
using Dapper;
using StackExchange.Redis;

namespace Shop.Api.Orders;

/// <summary>用 Dapper 讀寫 shop.orders 和 shop.order_items，寫入後清掉 Redis 的訂單快取。</summary>
public sealed class OrderRepository(IDbConnection connection, IDatabase cache) : IOrderRepository
{
    /// <summary>從資料庫讀一筆訂單。</summary>
    /// <param name="id">訂單編號</param>
    /// <returns>找不到時是 null</returns>
    public async Task<Order?> LoadAsync(int id)
    {
        var orders = await connection.QueryAsync<Order>("SELECT o.id, o.customer_id, o.total FROM shop.orders o JOIN shop.customers c ON c.id = o.customer_id WHERE o.id = @Id", new { Id = id });

        return orders.FirstOrDefault();
    }

    /// <summary>列出所有訂單。</summary>
    /// <returns>全部訂單</returns>
    public Task<IEnumerable<Order>> ListAsync() => connection.QueryAsync<Order>("SELECT id, customer_id, total FROM shop.orders");

    /// <summary>儲存訂單：更新主檔、清掉訂單明細，再清快取。</summary>
    /// <param name="order">要儲存的訂單</param>
    /// <returns>非同步完成</returns>
    public async Task SaveAsync(Order order)
    {
        await connection.ExecuteAsync("UPDATE shop.orders SET total = @Total WHERE id = @Id", order);
        await connection.ExecuteAsync("DELETE FROM shop.order_items WHERE order_id = @Id", order);
        await cache.KeyDeleteAsync($"order:{order.Id}");
    }
}
