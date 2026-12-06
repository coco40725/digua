using Shop.Pricing;

namespace Shop.Orders;

public sealed class OrderService(IOrderRepository repository, PriceRule priceRule)
{
    public async Task UpdateAsync(int id)
    {
        var order = await repository.LoadAsync(id);
        var total = priceRule.Compute(order.Total);

        await repository.SaveAsync(order with { Total = total });
    }

    public Task<Order> FindAsync(int id) => repository.LoadAsync(id);

    public Task RecalculateAsync() => UpdateAsync(0);
}
