using Shop.GraphQL;

namespace Shop.Orders;

public sealed class ShopQuery : ObjectGraphType
{
    public ShopQuery(IOrderRepository repository)
    {
        Name = "Query";

        Field("orders")
            .ResolveAsync(context => BatchLoader.LoadAsync(repository.LoadAsync, 2));
    }
}
