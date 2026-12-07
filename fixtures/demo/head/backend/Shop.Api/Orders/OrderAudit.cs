using System.Data;
using System.Text;
using Dapper;
using Google.Cloud.Storage.V1;

namespace Shop.Api.Orders;

/// <summary>寫入訂單金額異動的稽核紀錄，並把一份副本存到 GCS。</summary>
public sealed class OrderAudit(IDbConnection connection, StorageClient archive)
{
    /// <summary>記一筆訂單金額異動到稽核表，再把副本上傳到 shop-audit-archive。</summary>
    /// <param name="orderId">訂單編號</param>
    /// <param name="total">異動後的金額</param>
    /// <returns>寫入的筆數</returns>
    public async Task<int> RecordAsync(int orderId, decimal total)
    {
        var inserted = await connection.ExecuteAsync("INSERT INTO shop.order_audit (order_id, total) VALUES (@OrderId, @Total)", new { OrderId = orderId, Total = total });
        using var snapshot = new MemoryStream(Encoding.UTF8.GetBytes($"{{\"order_id\":{orderId},\"total\":{total}}}"));

        await archive.UploadObjectAsync("shop-audit-archive", $"orders/{orderId}.json", "application/json", snapshot);

        return inserted;
    }
}
