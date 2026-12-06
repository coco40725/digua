using Shop.Web;

namespace Shop.Orders;

[Route("orders")]
public sealed class OrderController(OrderService service) : ControllerBase
{
    [HttpPut("{id}")]
    public Task UpdateAsync(int id) => service.UpdateAsync(id);

    [HttpGet]
    public Task<Order> GetAsync(int id) => service.FindAsync(Normalize(id));

    private static int Normalize(int id) => Math.Max(id, 0);
}
