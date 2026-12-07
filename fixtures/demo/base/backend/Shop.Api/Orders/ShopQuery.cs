using Shop.Api.GraphQL;

namespace Shop.Api.Orders;

public sealed class ShopQuery : ObjectGraphType
{
    public ShopQuery(OrderService orders, Customers.CustomerService customers)
    {
        Name = "Query";

        Field("orders").Resolve(context => orders.ListAsync());
        Field("order").Resolve(context => orders.FindAsync(1));
        Field("customer").Resolve(context => customers.FindAsync(1));
    }
}
