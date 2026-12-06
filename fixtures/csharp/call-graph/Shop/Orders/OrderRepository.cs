namespace Shop.Orders;

public sealed class OrderRepository : IOrderRepository
{
    public Task<Order> LoadAsync(int id) => Task.FromResult(new Order(id, 0));

    public Task SaveAsync(Order order) => Task.CompletedTask;
}
