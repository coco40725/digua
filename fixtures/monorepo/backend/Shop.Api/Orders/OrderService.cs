namespace Shop.Api.Orders;

public sealed class OrderService
{
    private readonly List<Order> orders = [new Order(1, 10m)];

    public IReadOnlyList<Order> List()
    {
        return orders;
    }

    public void Update(int id, decimal total)
    {
        orders[0] = new Order(id, total);
    }
}
