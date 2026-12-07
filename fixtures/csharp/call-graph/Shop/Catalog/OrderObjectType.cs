using Shop.HotChocolate;
using Shop.Orders;

namespace Shop.Catalog;

public sealed class OrderObjectType : ObjectType<Order>
{
    protected override void Configure(IObjectTypeDescriptor<Order> descriptor)
    {
        descriptor.Field("label")
            .Description("A label.")
            .Resolve(context => OrderLabels.Describe(1));

        descriptor.Field(order => order.Total)
            .ResolveWith<OrderLabels>(labels => labels.GetTotalAsync(1));
    }
}
