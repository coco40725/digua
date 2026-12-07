using System.Net.Http.Json;

namespace Shop.Api.Orders;

/// <summary>訂單的商業邏輯：查詢、更新金額。</summary>
public sealed class OrderService(IOrderRepository repository, OrderAudit audit, HttpClient notifications)
{
    /// <summary>列出所有訂單。</summary>
    /// <returns>全部訂單</returns>
    public Task<IEnumerable<Order>> ListAsync() => repository.ListAsync();

    /// <summary>依編號找訂單，不含明細。</summary>
    /// <param name="id">訂單編號</param>
    /// <returns>找不到時是 null</returns>
    public Task<Order?> FindAsync(int id) => repository.LoadAsync(id, includeItems: false);

    /// <summary>更新訂單金額；金額沒變就不寫入，寫入後記一筆稽核並通知 notification-service。</summary>
    /// <param name="id">訂單編號</param>
    /// <param name="total">新的訂單金額</param>
    /// <returns>非同步完成</returns>
    public async Task UpdateAsync(int id, decimal total)
    {
        var order = await repository.LoadAsync(id, includeItems: true);

        if (order is null || order.Total == total)
        {
            return;
        }

        await repository.SaveAsync(order with { Total = total });
        await audit.RecordAsync(id, total);
        await notifications.PostAsJsonAsync("http://notification-service/api/notifications", new { OrderId = id, Total = total });
    }
}
