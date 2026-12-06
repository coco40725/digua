namespace Shop.Orders;

public interface IOrderRepository
{
    Task<Order> LoadAsync(int id);

    Task SaveAsync(Order order);
}
