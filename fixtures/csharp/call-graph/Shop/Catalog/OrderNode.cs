using Shop.HotChocolate;
using Shop.Orders;

namespace Shop.Catalog;

[ObjectType<Order>]
public static class OrderNode
{
    public static decimal GetDiscount(Order order) => order.Total / 10;

    public static Task<Order> GetPreviousAsync(Order order, OrderByIdDataLoader loader) => loader.LoadAsync(order.Id - 1);

    public static Task<Order> GetNextAsync(Order order, IOrderByNumberDataLoader loader) => loader.LoadAsync(order.Id + 1);
}
