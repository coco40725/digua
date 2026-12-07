using System.Net.Http.Json;

namespace Shop.Api.Orders;

/// <summary>訂單的商業邏輯：查詢、更新金額。</summary>
public sealed class OrderService(IOrderRepository repository, HttpClient notifications)
{
    /// <summary>列出所有訂單。</summary>
    /// <returns>全部訂單</returns>
    public Task<IEnumerable<Order>> ListAsync() => repository.ListAsync();

    /// <summary>依編號找訂單。</summary>
    /// <param name="id">訂單編號</param>
    /// <returns>找不到時是 null</returns>
    public Task<Order?> FindAsync(int id) => repository.LoadAsync(id);

    /// <summary>更新訂單金額，寫入後通知 notification-service。</summary>
    /// <param name="id">訂單編號</param>
    /// <param name="total">新的訂單金額</param>
    /// <returns>非同步完成</returns>
    public async Task UpdateAsync(int id, decimal total)
    {
        var order = await repository.LoadAsync(id);

        if (order is not null)
        {
            await repository.SaveAsync(order with { Total = total });
            await notifications.PostAsJsonAsync("http://notification-service/api/notifications", new { OrderId = id, Total = total });
        }
    }
}
