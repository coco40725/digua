using System.Data;
using Dapper;

namespace Shop.Api.Checkout;

/// <summary>用 Dapper 寫入 shop.payments。</summary>
public sealed class PaymentRepository(IDbConnection connection)
{
    /// <summary>記一筆付款。</summary>
    /// <param name="orderId">訂單編號</param>
    /// <param name="amount">付款金額</param>
    /// <returns>寫入的筆數</returns>
    public Task<int> InsertAsync(int orderId, decimal amount) =>
        connection.ExecuteAsync("INSERT INTO shop.payments (order_id, amount) VALUES (@OrderId, @Amount)", new { OrderId = orderId, Amount = amount });
}
