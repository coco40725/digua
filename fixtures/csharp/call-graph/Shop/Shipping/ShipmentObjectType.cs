using Shop.HotChocolate;

namespace Shop.Shipping;

public sealed class ShipmentObjectType : ObjectType<Shipment>
{
    protected override void Configure(IObjectTypeDescriptor<Shipment> descriptor)
    {
        descriptor.Field("heaviest")
            .Type<NonNullType<ObjectType<Parcel>>>()
            .Resolve(context => new Parcel(0));

        descriptor.Field(shipment => shipment.Carrier)
            .Description("Who carries it.");
    }
}
