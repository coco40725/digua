namespace Shop.Api.Orders;

/// <summary>訂單的資料存取介面。</summary>
public interface IOrderRepository
{
    Task<Order?> LoadAsync(int id, bool includeItems);

    Task<IEnumerable<Order>> ListAsync();

    Task SaveAsync(Order order);
}
