using Shop.HotChocolate;
using Shop.Orders;

namespace Shop.Catalog;

public sealed class OrderByIdDataLoader(IOrderRepository repository) : BatchDataLoader<int, Order>
{
    protected override async Task<IReadOnlyDictionary<int, Order>> LoadBatchAsync(IReadOnlyList<int> keys)
    {
        var order = await repository.LoadAsync(keys[0]);

        return new Dictionary<int, Order> { [keys[0]] = order };
    }
}
