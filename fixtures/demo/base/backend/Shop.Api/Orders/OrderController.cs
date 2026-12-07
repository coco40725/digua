using Shop.Api.Web;

namespace Shop.Api.Orders;

/// <summary>訂單的 REST API。</summary>
[Route("orders")]
public sealed class OrderController(OrderService service) : ControllerBase
{
    /// <summary>PUT /orders/{id}：更新訂單金額。</summary>
    /// <param name="id">路由上的訂單編號</param>
    /// <param name="total">request body 的金額</param>
    /// <returns>非同步完成</returns>
    [HttpPut("{id}")]
    public Task Update(int id, decimal total) => service.UpdateAsync(id, total);
}
