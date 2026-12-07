using Shop.HotChocolate;
using Shop.Orders;

namespace Shop.Catalog;

public static class OrderLoaders
{
    [DataLoader]
    public static async Task<IReadOnlyDictionary<int, Order>> GetOrderByNumberAsync(IReadOnlyList<int> numbers, IOrderRepository repository)
    {
        var order = await repository.LoadAsync(numbers[0]);

        return new Dictionary<int, Order> { [numbers[0]] = order };
    }
}

public interface IOrderByNumberDataLoader
{
    Task<Order> LoadAsync(int number);
}
