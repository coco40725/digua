using Shop.Web;

namespace Shop.Orders;

public static class OrderEndpoints
{
    private const string HealthPath = "/health";

    public static void Map(EndpointRouteBuilder app, OrderService service)
    {
        app.MapGet(HealthPath, () => "ok");
        app.MapControllerRoute("default", "legacy/{controller=Home}/{action=Index}/{id?}");

        var group = app.MapGroup("/api/orders");

        group.MapPost("/{id}/recalculate", (int id) => service.UpdateAsync(id));
        group.MapGet("/{id}", FindAsync);
    }

    private static Task<Order> FindAsync(int id, IOrderRepository repository) => repository.LoadAsync(id);
}
