using Shop.Api.Web;

namespace Shop.Api.Orders;

[Route("orders")]
public sealed class OrderController(OrderService service) : ControllerBase
{
    [HttpPut("{id}")]
    public void Update(int id, decimal total) => service.Update(id, total);
}
