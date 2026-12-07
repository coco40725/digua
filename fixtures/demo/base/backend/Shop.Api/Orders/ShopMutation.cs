using Shop.Api.GraphQL;

namespace Shop.Api.Orders;

public sealed class ShopMutation : ObjectGraphType
{
    public ShopMutation(OrderService orders)
    {
        Name = "Mutation";

        Field("updateOrder").Resolve(context => orders.UpdateAsync(1, 0m));
    }
}
