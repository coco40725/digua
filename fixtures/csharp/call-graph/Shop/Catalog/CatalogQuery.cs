using Shop.HotChocolate;
using Shop.Orders;

namespace Shop.Catalog;

public sealed class CatalogQuery
{
    public Task<Order> GetOrderAsync(int id, IOrderRepository repository) => repository.LoadAsync(id);

    [GraphQLName("featured")]
    public Task<Order> LoadHighlightAsync(IOrderRepository repository) => repository.LoadAsync(Normalize(1));

    [GraphQLIgnore]
    public int CountIgnored() => 0;

    private static int Normalize(int id) => Math.Max(id, 0);
}
