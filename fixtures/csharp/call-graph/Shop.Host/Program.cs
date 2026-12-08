using Shop.Orders;
using Shop.Pricing;
using Shop.Web;

var service = new OrderService(new OrderRepository(), new DiscountRule());
var app = new EndpointRouteBuilder();

app.MapGet("/ready", () => service.UpdateAsync(1));

await service.RecalculateAsync();

static class Warmup
{
    public static Task WarmAsync(OrderService service) => service.FindAsync(1);
}
