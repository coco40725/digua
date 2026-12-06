using Shop.GraphQL;

namespace Shop.Orders;

public sealed class OrderType : ObjectGraphType
{
    public OrderType(IOrderRepository repository)
    {
        Field("order")
            .Description("An order.")
            .ResolveAsync(context => BatchLoader.LoadAsync(repository.LoadAsync, 1));
    }
}
