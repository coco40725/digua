using Shop.Api.GraphQL;

namespace Shop.Api.Orders;

public sealed class ShopQuery : ObjectGraphType
{
    public ShopQuery(OrderService service)
    {
        Name = "Query";

        Field("orders").Resolve(context => service.List());
    }
}
