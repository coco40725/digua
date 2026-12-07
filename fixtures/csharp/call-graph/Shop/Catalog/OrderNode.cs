using Shop.HotChocolate;
using Shop.Orders;

namespace Shop.Catalog;

[ObjectType<Order>]
public static class OrderNode
{
    public static decimal GetDiscount(Order order) => order.Total / 10;
}
